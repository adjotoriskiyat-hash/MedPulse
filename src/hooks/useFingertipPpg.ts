"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { PPG, PPGMetrics, PPGState } from "@sontakey/ppg-js";
import {
  buildExposureLockConstraintSets,
  CAPTURE_TARGET_SAMPLES,
  computeCaptureProgress,
  computeMedianBpm,
  createInitialTorchBlackoutState,
  evaluateTorchBlackoutSample,
  FINGERTIP_PPG_CONFIG,
  formatCameraError,
  mapFingertipState,
  MIN_MANUAL_CAPTURE_SAMPLES,
  sanitizeOpticalBpm,
  type FingertipPpgStatus,
  type FingertipTorchState,
  type TorchBlackoutState,
} from "@/lib/optical-pulse-utils";

const MAX_WAVEFORM_POINTS = 90;
const WAVEFORM_FLUSH_MS = 75;
const NO_FINGER_HINT_MS = 3000;
const BLACKOUT_POLL_MS = 300;

const IDLE_GUIDANCE =
  "Tap Start Fingertip Check on a phone over HTTPS, then rest your fingertip gently over the rear camera and flash.";
const NO_TORCH_GUIDANCE =
  "No camera flash detected on this device — use a phone rear camera with flash, or hold your fingertip over the lens near a bright lamp.";
const MULTI_LENS_ALIGNMENT_HINT =
  "Shift fingertip slightly to cover the active main lens + flash lightly — don't press hard. (Multi-lens phones: try the top/main lens.)";
const TORCH_BLACKOUT_MESSAGE =
  "Phone flash auto-dimmed to prevent heat — wait a few seconds and retry, or use Face Camera mode.";

export interface UseFingertipPpgResult {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: FingertipPpgStatus;
  isActive: boolean;
  isStarting: boolean;
  isCaptured: boolean;
  showAlignmentHint: boolean;
  bpm: number | null;
  capturedBpm: number | null;
  capturedAt: string | null;
  captureProgress: number;
  guidance: string;
  qualityGood: boolean;
  qualityLabel: string;
  torchSupported: boolean | null;
  torchState: FingertipTorchState;
  waveform: number[];
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

function disposePpgInstance(instance: PPG | null, cleanupListeners?: (() => void) | null) {
  cleanupListeners?.();
  if (!instance) return;
  try {
    instance.stop();
  } catch {
    // Ignore stop errors during cleanup.
  }
  try {
    instance.destroy();
  } catch {
    // Ignore destroy errors during cleanup.
  }
}

function getActiveVideoTrack(videoEl: HTMLVideoElement | null): MediaStreamTrack | null {
  const stream = videoEl?.srcObject;
  if (!stream || !(stream instanceof MediaStream)) return null;
  return stream.getVideoTracks()[0] ?? null;
}

async function safelyLockExposureAndWb(
  videoEl: HTMLVideoElement | null,
  preserveTorch: boolean
): Promise<void> {
  const track = getActiveVideoTrack(videoEl);
  if (!track || track.readyState !== "live" || typeof track.getCapabilities !== "function") {
    return;
  }
  try {
    const caps = track.getCapabilities() as Record<string, unknown>;
    const constraintSets = buildExposureLockConstraintSets(caps, preserveTorch);
    for (const set of constraintSets) {
      await track
        .applyConstraints({
          advanced: [set as MediaTrackConstraintSet],
        })
        .catch(() => {});
    }
  } catch {
    // Ignore unsupported camera constraint capabilities.
  }
}

async function safelyReapplyTorch(videoEl: HTMLVideoElement | null): Promise<boolean> {
  const track = getActiveVideoTrack(videoEl);
  if (!track || track.readyState !== "live") return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: true } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function useFingertipPpg(): UseFingertipPpgResult {
  const [status, setStatus] = useState<FingertipPpgStatus>("idle");
  const [isStarting, setIsStarting] = useState(false);
  const [showAlignmentHint, setShowAlignmentHint] = useState(false);
  const [bpm, setBpm] = useState<number | null>(null);
  const [capturedBpm, setCapturedBpm] = useState<number | null>(null);
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [guidance, setGuidance] = useState<string>(IDLE_GUIDANCE);
  const [qualityGood, setQualityGood] = useState(false);
  const [qualityLabel, setQualityLabel] = useState<string>("Idle");
  const [torchSupported, setTorchSupported] = useState<boolean | null>(null);
  const [torchState, setTorchState] = useState<FingertipTorchState>("unknown");
  const [waveform, setWaveform] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const instanceRef = useRef<PPG | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const noFingerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blackoutIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const blackoutStateRef = useRef<TorchBlackoutState>(createInitialTorchBlackoutState());
  const exposureLockedRef = useRef(false);
  const runIdRef = useRef(0);
  const waveformBufferRef = useRef<number[]>([]);
  const lastFlushRef = useRef(0);
  const samplesRef = useRef<number[]>([]);
  const statusRef = useRef<FingertipPpgStatus>("idle");

  const clearNoFingerTimer = useCallback(() => {
    if (noFingerTimerRef.current !== null) {
      clearTimeout(noFingerTimerRef.current);
      noFingerTimerRef.current = null;
    }
  }, []);

  const clearBlackoutMonitor = useCallback(() => {
    if (blackoutIntervalRef.current !== null) {
      clearInterval(blackoutIntervalRef.current);
      blackoutIntervalRef.current = null;
    }
  }, []);

  const scheduleAlignmentHint = useCallback(
    (expectedRunId: number) => {
      clearNoFingerTimer();
      noFingerTimerRef.current = setTimeout(() => {
        if (runIdRef.current !== expectedRunId || statusRef.current !== "no_finger") {
          return;
        }
        setShowAlignmentHint(true);
        setGuidance(MULTI_LENS_ALIGNMENT_HINT);
      }, NO_FINGER_HINT_MS);
    },
    [clearNoFingerTimer]
  );

  const updateStatus = useCallback((next: FingertipPpgStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const teardownInstance = useCallback(() => {
    clearNoFingerTimer();
    clearBlackoutMonitor();
    abortRef.current?.abort();
    abortRef.current = null;

    const cleanupListeners = cleanupListenersRef.current;
    cleanupListenersRef.current = null;

    const instance = instanceRef.current;
    instanceRef.current = null;
    disposePpgInstance(instance, cleanupListeners);

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    waveformBufferRef.current = [];
    blackoutStateRef.current = createInitialTorchBlackoutState();
    exposureLockedRef.current = false;
  }, [clearBlackoutMonitor, clearNoFingerTimer]);

  const startBlackoutMonitor = useCallback(
    (expectedRunId: number) => {
      clearBlackoutMonitor();
      blackoutStateRef.current = createInitialTorchBlackoutState();

      if (typeof document === "undefined") return;
      if (!sampleCanvasRef.current) {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        sampleCanvasRef.current = canvas;
      }

      blackoutIntervalRef.current = setInterval(() => {
        if (runIdRef.current !== expectedRunId) return;
        const videoEl = videoRef.current;
        const canvas = sampleCanvasRef.current;
        if (
          !videoEl ||
          !canvas ||
          videoEl.readyState < 2 ||
          videoEl.videoWidth === 0 ||
          videoEl.videoHeight === 0
        ) {
          return;
        }
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        try {
          const sx = Math.floor(videoEl.videoWidth * 0.35);
          const sy = Math.floor(videoEl.videoHeight * 0.35);
          const sw = Math.max(1, Math.floor(videoEl.videoWidth * 0.3));
          const sh = Math.max(1, Math.floor(videoEl.videoHeight * 0.3));
          ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, 16, 16);
          const data = ctx.getImageData(0, 0, 16, 16).data;
          let r = 0;
          let g = 0;
          let b = 0;
          const pixels = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
          }
          const redMean = r / pixels;
          const greenMean = g / pixels;
          const blueMean = b / pixels;

          const { nextState, action } = evaluateTorchBlackoutSample({
            nowMs: Date.now(),
            redMean,
            greenMean,
            blueMean,
            prevState: blackoutStateRef.current,
          });
          blackoutStateRef.current = nextState;

          if (action === "attempt_reapply") {
            setTorchState("retrying");
            setGuidance("Flash dimmed briefly — attempting to restore rear flash...");
            void safelyReapplyTorch(videoEl);
          } else if (action === "blackout_stop") {
            runIdRef.current += 1;
            teardownInstance();
            setIsStarting(false);
            setShowAlignmentHint(false);
            setTorchState("blackout");
            updateStatus("error");
            setBpm(null);
            setCaptureProgress(0);
            setQualityGood(false);
            setQualityLabel("Flash auto-dimmed");
            setError(TORCH_BLACKOUT_MESSAGE);
            setGuidance(TORCH_BLACKOUT_MESSAGE);
          } else if (nextState.hadBrightFinger && nextState.darkSinceMs === null) {
            setTorchState((prev) => (prev === "retrying" ? "active" : prev));
          }
        } catch {
          // Ignore transient canvas read errors.
        }
      }, BLACKOUT_POLL_MS);
    },
    [clearBlackoutMonitor, teardownInstance, updateStatus]
  );

  const stop = useCallback(() => {
    runIdRef.current += 1;
    teardownInstance();
    setIsStarting(false);
    setShowAlignmentHint(false);

    if (statusRef.current === "captured") {
      return;
    }

    if (samplesRef.current.length >= MIN_MANUAL_CAPTURE_SAMPLES) {
      const median = computeMedianBpm(samplesRef.current);
      if (median !== null) {
        setBpm(median);
        setCapturedBpm(median);
        setCapturedAt(new Date().toISOString());
        setCaptureProgress(100);
        setQualityGood(true);
        setQualityLabel("Spot check captured");
        setTorchState("unknown");
        setError(null);
        setGuidance("Spot check stopped early — median reading kept.");
        updateStatus("captured");
        return;
      }
    }

    samplesRef.current = [];
    updateStatus("idle");
    setBpm(null);
    setCapturedBpm(null);
    setCapturedAt(null);
    setCaptureProgress(0);
    setQualityGood(false);
    setQualityLabel("Idle");
    setTorchSupported(null);
    setTorchState("unknown");
    setWaveform([]);
    setError(null);
    setGuidance(IDLE_GUIDANCE);
  }, [teardownInstance, updateStatus]);

  const start = useCallback(async () => {
    runIdRef.current += 1;
    const currentRunId = runIdRef.current;
    teardownInstance();
    samplesRef.current = [];
    setShowAlignmentHint(false);

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      updateStatus("error");
      setIsStarting(false);
      setBpm(null);
      setCapturedBpm(null);
      setCapturedAt(null);
      setCaptureProgress(0);
      setQualityGood(false);
      setQualityLabel("Unavailable");
      setTorchState("unsupported");
      setError(
        "Rear camera PPG requires HTTPS (or localhost) and a browser with camera support."
      );
      setGuidance("Open PulsePass over HTTPS on a phone to test fingertip pulse preview.");
      return;
    }

    setIsStarting(true);
    setError(null);
    setBpm(null);
    setCapturedBpm(null);
    setCapturedAt(null);
    setCaptureProgress(0);
    setQualityGood(false);
    setQualityLabel("Starting camera...");
    setTorchState("unknown");
    setWaveform([]);
    updateStatus("no_finger");
    setGuidance("Starting rear camera and flash — keep fingertip ready over the lens.");

    let localPpg: PPG | null = null;
    let removeLocalListeners: (() => void) | null = null;
    let detectedTorch: boolean | null = null;

    try {
      const ppgModule = await import("@sontakey/ppg-js");
      if (runIdRef.current !== currentRunId) {
        return;
      }

      // Tolerate Android AE/AWB brightness adjustments (settleSec: 2, wider drift bounds)
      // while keeping strict metrics.quality.good gating so BPM is never fabricated from noise.
      const ppg = new ppgModule.PPG({
        video: videoRef.current,
        signal: {
          hopSec: FINGERTIP_PPG_CONFIG.hopSec,
          fingerState: {
            settleSec: FINGERTIP_PPG_CONFIG.settleSec,
            driftEnterFraction: FINGERTIP_PPG_CONFIG.driftEnterFraction,
            driftExitFraction: FINGERTIP_PPG_CONFIG.driftExitFraction,
            driftFloorCounts: FINGERTIP_PPG_CONFIG.driftFloorCounts,
            bounceGraceSec: FINGERTIP_PPG_CONFIG.bounceGraceSec,
            presence: {
              minRed: FINGERTIP_PPG_CONFIG.minRed,
              minRedShare: FINGERTIP_PPG_CONFIG.minRedShare,
            },
          },
          quality: {
            minIbiCount60s: FINGERTIP_PPG_CONFIG.minIbiCount60s,
          },
        },
        camera: {
          facingMode: "environment",
          torch: true,
          lockExposure: "measuring",
        },
        wakeLock: true,
        motion: false,
        debug: {
          persistLastSession: false,
          includeUserAgent: false,
        },
      });
      localPpg = ppg;
      instanceRef.current = ppg;

      const controller = new AbortController();
      abortRef.current = controller;

      const onReady = (ev: CustomEvent<{ torchSupported: boolean }>) => {
        if (runIdRef.current !== currentRunId) return;
        detectedTorch = ev.detail.torchSupported;
        setTorchSupported(ev.detail.torchSupported);
        setTorchState(ev.detail.torchSupported ? "active" : "unsupported");
      };

      const onState = (ev: CustomEvent<{ state: PPGState; reason: string | null }>) => {
        if (runIdRef.current !== currentRunId) return;
        const mapped = mapFingertipState(ev.detail.state);
        updateStatus(mapped);
        if (mapped === "no_finger") {
          samplesRef.current = [];
          setBpm(null);
          setCaptureProgress(0);
          setQualityGood(false);
          setQualityLabel("No finger");
          setShowAlignmentHint(false);
          setGuidance(
            detectedTorch === false
              ? NO_TORCH_GUIDANCE
              : "Cover the rear camera lens and flash gently with your fingertip."
          );
          scheduleAlignmentHint(currentRunId);
        } else if (mapped === "settling") {
          clearNoFingerTimer();
          setShowAlignmentHint(false);
          blackoutStateRef.current = {
            ...blackoutStateRef.current,
            hadBrightFinger: true,
            darkSinceMs: null,
          };
          setQualityLabel("Settling (~2s)...");
          setGuidance("Finger detected — hold still for ~2 seconds while signal locks.");
          if (!exposureLockedRef.current && blackoutStateRef.current.hadBrightFinger) {
            exposureLockedRef.current = true;
            void safelyLockExposureAndWb(videoRef.current, detectedTorch === true);
          }
        } else if (mapped === "measuring") {
          clearNoFingerTimer();
          setShowAlignmentHint(false);
          blackoutStateRef.current = {
            ...blackoutStateRef.current,
            hadBrightFinger: true,
            darkSinceMs: null,
          };
          setQualityLabel("Collecting beats...");
          setGuidance("Measuring pulse — hold fingertip steady with light, even pressure.");
        }
      };

      const onMetrics = (ev: CustomEvent<PPGMetrics>) => {
        if (runIdRef.current !== currentRunId) return;
        const m = ev.detail;
        const good = Boolean(m.quality?.good);
        setQualityGood(good);
        setQualityLabel(good ? "Good signal" : (m.quality?.reason ?? "Checking signal"));

        const validBpm = sanitizeOpticalBpm(
          m.heartRate,
          good,
          FINGERTIP_PPG_CONFIG.minBpm,
          FINGERTIP_PPG_CONFIG.maxBpm
        );
        if (good && validBpm !== null) {
          clearNoFingerTimer();
          setShowAlignmentHint(false);
          samplesRef.current.push(validBpm);
          const median = computeMedianBpm(samplesRef.current);
          const progress = computeCaptureProgress(
            samplesRef.current.length,
            CAPTURE_TARGET_SAMPLES.fingertip
          );
          setBpm(median);
          setCaptureProgress(progress);

          if (
            median !== null &&
            samplesRef.current.length >= CAPTURE_TARGET_SAMPLES.fingertip
          ) {
            runIdRef.current += 1;
            disposePpgInstance(localPpg, removeLocalListeners);
            teardownInstance();
            setCapturedBpm(median);
            setCapturedAt(new Date().toISOString());
            setCaptureProgress(100);
            setQualityGood(true);
            setQualityLabel("Spot check captured");
            setTorchState("unknown");
            updateStatus("captured");
            setGuidance("Spot check complete — rear camera and flash turned off automatically.");
            return;
          }

          setGuidance(
            m.guidanceMessage ||
              "Good signal — keep fingertip still while capturing median reading."
          );
          return;
        }

        if (samplesRef.current.length === 0) {
          setBpm(null);
        }
        if (statusRef.current === "no_finger") {
          return;
        }
        if (m.guidanceMessage) {
          setGuidance(m.guidanceMessage);
        }
      };

      const onWaveform = (ev: CustomEvent<{ value: number }>) => {
        if (runIdRef.current !== currentRunId) return;
        const val = ev.detail.value;
        if (!Number.isFinite(val)) return;

        const buf = waveformBufferRef.current;
        buf.push(val);
        if (buf.length > MAX_WAVEFORM_POINTS) {
          buf.splice(0, buf.length - MAX_WAVEFORM_POINTS);
        }

        const now = performance.now();
        if (now - lastFlushRef.current >= WAVEFORM_FLUSH_MS) {
          lastFlushRef.current = now;
          setWaveform([...buf]);
        }
      };

      const onError = (ev: CustomEvent<{ error: unknown }>) => {
        if (runIdRef.current !== currentRunId) return;
        const msg = formatCameraError(
          ev.detail?.error,
          "Rear camera PPG stopped unexpectedly."
        );
        teardownInstance();
        setIsStarting(false);
        setShowAlignmentHint(false);
        setTorchState("unknown");
        updateStatus("error");
        setBpm(null);
        setCaptureProgress(0);
        setQualityGood(false);
        setQualityLabel("Error");
        setError(msg);
        setGuidance(msg);
      };

      ppg.addEventListener("ready", onReady);
      ppg.addEventListener("state", onState);
      ppg.addEventListener("metrics", onMetrics);
      ppg.addEventListener("waveform", onWaveform);
      ppg.addEventListener("error", onError);

      removeLocalListeners = () => {
        ppg.removeEventListener("ready", onReady);
        ppg.removeEventListener("state", onState);
        ppg.removeEventListener("metrics", onMetrics);
        ppg.removeEventListener("waveform", onWaveform);
        ppg.removeEventListener("error", onError);
      };
      cleanupListenersRef.current = removeLocalListeners;

      await ppg.start(controller.signal);

      if (runIdRef.current !== currentRunId) {
        disposePpgInstance(localPpg, removeLocalListeners);
        teardownInstance();
        return;
      }

      const hasTorch = detectedTorch ?? ppg.capabilities.torchSupported;
      setTorchSupported(hasTorch);
      setTorchState(hasTorch ? "active" : "unsupported");
      setIsStarting(false);
      setGuidance(
        hasTorch
          ? "Cover the rear camera lens and flash gently with your fingertip."
          : NO_TORCH_GUIDANCE
      );
      if (hasTorch) {
        startBlackoutMonitor(currentRunId);
      }
      if (statusRef.current === "no_finger") {
        scheduleAlignmentHint(currentRunId);
      }
    } catch (err) {
      if (runIdRef.current !== currentRunId) {
        disposePpgInstance(localPpg, removeLocalListeners);
        return;
      }
      disposePpgInstance(localPpg, removeLocalListeners);
      teardownInstance();
      const msg = formatCameraError(
        err,
        "Unable to start fingertip camera PPG on this device."
      );
      setIsStarting(false);
      setShowAlignmentHint(false);
      setTorchState("unknown");
      updateStatus("error");
      setBpm(null);
      setCaptureProgress(0);
      setQualityGood(false);
      setQualityLabel("Unavailable");
      setError(msg);
      setGuidance(msg);
    }
  }, [clearNoFingerTimer, scheduleAlignmentHint, startBlackoutMonitor, teardownInstance, updateStatus]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      teardownInstance();
    };
  }, [teardownInstance]);

  const isActive =
    status === "no_finger" || status === "settling" || status === "measuring";

  return {
    videoRef,
    status,
    isActive,
    isStarting,
    isCaptured: status === "captured",
    showAlignmentHint,
    bpm,
    capturedBpm,
    capturedAt,
    captureProgress,
    guidance,
    qualityGood,
    qualityLabel,
    torchSupported,
    torchState,
    waveform,
    error,
    start,
    stop,
  };
}
