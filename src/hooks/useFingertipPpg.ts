"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { PPG, PPGMetrics, PPGState } from "@sontakey/ppg-js";
import {
  CAPTURE_TARGET_SAMPLES,
  computeCaptureProgress,
  computeMedianBpm,
  formatCameraError,
  mapFingertipState,
  MIN_MANUAL_CAPTURE_SAMPLES,
  sanitizeOpticalBpm,
  type FingertipPpgStatus,
} from "@/lib/optical-pulse-utils";

const MAX_WAVEFORM_POINTS = 90;
const WAVEFORM_FLUSH_MS = 75;
const NO_FINGER_HINT_MS = 3000;

const IDLE_GUIDANCE =
  "Tap Start Fingertip Check on a phone over HTTPS, then rest your fingertip gently over the rear camera and flash.";

const NO_TORCH_GUIDANCE =
  "No camera flash detected on this device — use a phone rear camera with flash, or hold your fingertip over the lens near a bright lamp.";

const MULTI_LENS_ALIGNMENT_HINT =
  "Shift fingertip slightly to cover the active main lens + flash lightly — don't press hard. (Multi-lens phones: try the top/main lens.)";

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
  const [waveform, setWaveform] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const instanceRef = useRef<PPG | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const noFingerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  const scheduleAlignmentHint = useCallback(
    (expectedRunId: number) => {
      clearNoFingerTimer();
      noFingerTimerRef.current = setTimeout(() => {
        if (
          runIdRef.current !== expectedRunId ||
          statusRef.current !== "no_finger"
        ) {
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
  }, [clearNoFingerTimer]);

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

      // Slightly relax finger-presence thresholds for multi-lens Android phones with wider
      // flash-to-lens spacing while keeping metrics.quality.good gating strictly unchanged.
      const ppg = new ppgModule.PPG({
        video: videoRef.current,
        signal: {
          hopSec: 1,
          fingerState: {
            settleSec: 5,
            driftEnterFraction: 0.045,
            presence: {
              minRed: 35,
              minRedShare: 0.42,
            },
          },
        },
        camera: {
          facingMode: "environment",
          torch: true,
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
          samplesRef.current = [];
          setBpm(null);
          setCaptureProgress(0);
          setQualityGood(false);
          setQualityLabel("Settling...");
          setGuidance("Finger detected — hold still for ~5 seconds while signal stabilises.");
        } else if (mapped === "measuring") {
          clearNoFingerTimer();
          setShowAlignmentHint(false);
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

        const validBpm = sanitizeOpticalBpm(m.heartRate, good);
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
      setIsStarting(false);
      setGuidance(
        hasTorch
          ? "Cover the rear camera lens and flash gently with your fingertip."
          : NO_TORCH_GUIDANCE
      );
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
      updateStatus("error");
      setBpm(null);
      setCaptureProgress(0);
      setQualityGood(false);
      setQualityLabel("Unavailable");
      setError(msg);
      setGuidance(msg);
    }
  }, [clearNoFingerTimer, scheduleAlignmentHint, teardownInstance, updateStatus]);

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
    waveform,
    error,
    start,
    stop,
  };
}
