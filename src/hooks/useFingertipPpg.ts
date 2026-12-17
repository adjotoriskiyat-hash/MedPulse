"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PPG, PPGMetrics, PPGState } from "@sontakey/ppg-js";
import {
  formatCameraError,
  mapFingertipState,
  sanitizeOpticalBpm,
  type FingertipPpgStatus,
} from "@/lib/optical-pulse-utils";

const MAX_WAVEFORM_POINTS = 90;
const WAVEFORM_FLUSH_MS = 75;

const IDLE_GUIDANCE =
  "Tap Start Fingertip Check on a phone over HTTPS, then rest your fingertip gently over the rear camera and flash.";

const NO_TORCH_GUIDANCE =
  "No camera flash detected on this device — use a phone rear camera with flash, or hold your fingertip over the lens near a bright lamp.";

export interface UseFingertipPpgResult {
  status: FingertipPpgStatus;
  isActive: boolean;
  isStarting: boolean;
  bpm: number | null;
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
  const [bpm, setBpm] = useState<number | null>(null);
  const [guidance, setGuidance] = useState<string>(IDLE_GUIDANCE);
  const [qualityGood, setQualityGood] = useState(false);
  const [qualityLabel, setQualityLabel] = useState<string>("Idle");
  const [torchSupported, setTorchSupported] = useState<boolean | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const instanceRef = useRef<PPG | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const waveformBufferRef = useRef<number[]>([]);
  const lastFlushRef = useRef(0);

  const teardownInstance = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    const cleanupListeners = cleanupListenersRef.current;
    cleanupListenersRef.current = null;

    const instance = instanceRef.current;
    instanceRef.current = null;
    disposePpgInstance(instance, cleanupListeners);

    waveformBufferRef.current = [];
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    teardownInstance();
    setIsStarting(false);
    setStatus("idle");
    setBpm(null);
    setQualityGood(false);
    setQualityLabel("Idle");
    setTorchSupported(null);
    setWaveform([]);
    setError(null);
    setGuidance(IDLE_GUIDANCE);
  }, [teardownInstance]);

  const start = useCallback(async () => {
    runIdRef.current += 1;
    const currentRunId = runIdRef.current;
    teardownInstance();

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus("error");
      setIsStarting(false);
      setBpm(null);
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
    setQualityGood(false);
    setQualityLabel("Starting camera...");
    setWaveform([]);
    setStatus("no_finger");
    setGuidance("Starting rear camera and flash — keep fingertip ready over the lens.");

    let localPpg: PPG | null = null;
    let removeLocalListeners: (() => void) | null = null;
    let detectedTorch: boolean | null = null;

    try {
      const ppgModule = await import("@sontakey/ppg-js");
      if (runIdRef.current !== currentRunId) {
        return;
      }

      const ppg = new ppgModule.PPG({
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
        setStatus(mapped);
        if (mapped === "no_finger") {
          setBpm(null);
          setQualityGood(false);
          setQualityLabel("No finger");
          setGuidance(
            detectedTorch === false
              ? NO_TORCH_GUIDANCE
              : "Cover the rear camera lens and flash gently with your fingertip."
          );
        } else if (mapped === "settling") {
          setBpm(null);
          setQualityGood(false);
          setQualityLabel("Settling...");
          setGuidance("Finger detected — hold still for ~6 seconds while signal stabilises.");
        } else if (mapped === "measuring") {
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
        setBpm(sanitizeOpticalBpm(m.heartRate, good));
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
        setStatus("error");
        setBpm(null);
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

      // Guard against stop/collapse/unmount occurring while getUserMedia or _openCamera was pending:
      // PPGMonitor does not re-check AbortSignal after _openCamera resolves, so dispose the local handle directly.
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
      setStatus("error");
      setBpm(null);
      setQualityGood(false);
      setQualityLabel("Unavailable");
      setError(msg);
      setGuidance(msg);
    }
  }, [teardownInstance]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      teardownInstance();
    };
  }, [teardownInstance]);

  const isActive =
    status === "no_finger" || status === "settling" || status === "measuring";

  return {
    status,
    isActive,
    isStarting,
    bpm,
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
