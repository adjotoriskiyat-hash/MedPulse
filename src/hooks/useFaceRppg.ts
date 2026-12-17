"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RppgSession } from "@elata-biosciences/rppg-web";
import {
  CAPTURE_TARGET_SAMPLES,
  computeCaptureProgress,
  computeMedianBpm,
  createRppgAdapterSource,
  FACE_DIP_TOLERANCE_MS,
  formatCameraError,
  MIN_MANUAL_CAPTURE_SAMPLES,
  normalizeWasmModuleExport,
  sanitizeOpticalBpm,
  toQualityPercent,
  type FaceRppgStatus,
} from "@/lib/optical-pulse-utils";

const POLL_INTERVAL_MS = 600;
const IDLE_GUIDANCE =
  "Tap Start Face Check to run a short on-device spot check via your front camera (never uploaded).";

export interface UseFaceRppgResult {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: FaceRppgStatus;
  isActive: boolean;
  isStarting: boolean;
  isCaptured: boolean;
  bpm: number | null;
  capturedBpm: number | null;
  capturedAt: string | null;
  captureProgress: number;
  confidence: number | null;
  signalQuality: number | null;
  guidance: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

function stopMediaTracks(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore individual track stop failures.
    }
  });
}

export function useFaceRppg(): UseFaceRppgResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<RppgSession | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const runIdRef = useRef(0);
  const samplesRef = useRef<number[]>([]);
  const lastGoodAtRef = useRef<number | null>(null);
  const statusRef = useRef<FaceRppgStatus>("idle");

  const [status, setStatus] = useState<FaceRppgStatus>("idle");
  const [isStarting, setIsStarting] = useState(false);
  const [bpm, setBpm] = useState<number | null>(null);
  const [capturedBpm, setCapturedBpm] = useState<number | null>(null);
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [signalQuality, setSignalQuality] = useState<number | null>(null);
  const [guidance, setGuidance] = useState<string>(IDLE_GUIDANCE);
  const [error, setError] = useState<string | null>(null);

  const updateStatus = useCallback((next: FaceRppgStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const teardownMediaAndSession = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) {
      void session.dispose().catch(() => {
        // Ignore disposal errors during teardown.
      });
    }

    const stream = streamRef.current;
    streamRef.current = null;
    stopMediaTracks(stream);

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stop = useCallback(() => {
    runIdRef.current += 1;
    teardownMediaAndSession();
    setIsStarting(false);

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
        setError(null);
        setGuidance("Spot check stopped early — median reading kept.");
        updateStatus("captured");
        return;
      }
    }

    samplesRef.current = [];
    lastGoodAtRef.current = null;
    updateStatus("idle");
    setBpm(null);
    setCapturedBpm(null);
    setCapturedAt(null);
    setCaptureProgress(0);
    setConfidence(null);
    setSignalQuality(null);
    setError(null);
    setGuidance(IDLE_GUIDANCE);
  }, [teardownMediaAndSession, updateStatus]);

  const start = useCallback(async () => {
    runIdRef.current += 1;
    const currentRunId = runIdRef.current;
    teardownMediaAndSession();
    samplesRef.current = [];
    lastGoodAtRef.current = null;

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
      setError(
        "Face camera rPPG requires HTTPS (or localhost) and a browser with webcam support."
      );
      setGuidance("Open PulsePass over HTTPS to test local camera pulse preview.");
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) {
      updateStatus("error");
      setError("Camera preview surface is not ready yet. Please try again.");
      return;
    }

    setIsStarting(true);
    updateStatus("starting");
    setError(null);
    setBpm(null);
    setCapturedBpm(null);
    setCapturedAt(null);
    setCaptureProgress(0);
    setConfidence(null);
    setSignalQuality(null);
    setGuidance("Requesting front camera access...");

    let localStream: MediaStream | null = null;
    let localSession: RppgSession | null = null;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      localStream = stream;

      if (runIdRef.current !== currentRunId) {
        stopMediaTracks(localStream);
        return;
      }

      streamRef.current = stream;
      videoEl.srcObject = stream;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;

      setGuidance("Loading on-device optical pulse engine...");
      const rppgModule = await import("@elata-biosciences/rppg-web");

      if (runIdRef.current !== currentRunId) {
        stopMediaTracks(localStream);
        teardownMediaAndSession();
        return;
      }

      await rppgModule.ensureVideoPlaying(videoEl, { timeoutMs: 5000 });

      if (runIdRef.current !== currentRunId) {
        stopMediaTracks(localStream);
        teardownMediaAndSession();
        return;
      }

      const session = await rppgModule.createRppgSession({
        video: videoEl,
        sampleRate: 30,
        windowSec: 10,
        backend: "auto",
        faceMesh: "off",
        wasmJsUrl: "/pkg/rppg_wasm.js",
        wasmBinaryUrl: "/pkg/rppg_wasm_bg.wasm",
        wasmImporter: async (url: string) => {
          const resolvedUrl = new URL(url, window.location.origin).href;
          const mod = (await import(/* webpackIgnore: true */ resolvedUrl)) as {
            RppgPipeline?: unknown;
            WasmRppgPipeline?: unknown;
            default?: unknown;
          };
          return normalizeWasmModuleExport(mod);
        },
      });
      localSession = session;

      if (runIdRef.current !== currentRunId) {
        void localSession.dispose().catch(() => {});
        stopMediaTracks(localStream);
        teardownMediaAndSession();
        return;
      }

      if (session.backendMode === "unavailable") {
        void localSession.dispose().catch(() => {});
        stopMediaTracks(localStream);
        teardownMediaAndSession();
        const isOfflineNow = typeof navigator !== "undefined" && !navigator.onLine;
        const fallbackMsg = isOfflineNow
          ? "Optical pulse WebAssembly module is not cached offline yet. Open Face Camera preview once while online to cache it."
          : "Optical pulse WebAssembly engine could not initialise in this browser.";
        setIsStarting(false);
        updateStatus("error");
        setError(fallbackMsg);
        setGuidance(
          isOfflineNow
            ? "Reconnect briefly to cache the local WebAssembly pulse engine, or use the offline simulator above."
            : "Try reloading over HTTPS in a modern browser with WebAssembly enabled."
        );
        return;
      }

      sessionRef.current = session;
      const adapter = rppgModule.createRppgAppAdapter({ affect: false });
      const adapterSource = createRppgAdapterSource(session);

      setIsStarting(false);
      updateStatus("warming_up");
      setGuidance(
        "Warming up (~10s) — centre your face in even light and hold still."
      );

      const pollOnce = () => {
        if (runIdRef.current !== currentRunId || !sessionRef.current) return;
        try {
          const snapshot = adapter.getSnapshot(adapterSource);
          setConfidence(toQualityPercent(snapshot.metrics.confidence));
          setSignalQuality(toQualityPercent(snapshot.metrics.signal_quality));

          if (snapshot.status === "failed") {
            const failMsg =
              snapshot.normalizedError?.message ??
              "Face camera pulse engine encountered a runtime error.";
            teardownMediaAndSession();
            updateStatus("error");
            setBpm(null);
            setCaptureProgress(0);
            setError(failMsg);
            setGuidance(failMsg);
            return;
          }

          const validBpm = sanitizeOpticalBpm(
            snapshot.publishBpm,
            snapshot.canPublish
          );
          const nowMs = Date.now();

          if (validBpm !== null) {
            samplesRef.current.push(validBpm);
            lastGoodAtRef.current = nowMs;
            const median = computeMedianBpm(samplesRef.current);
            const progress = computeCaptureProgress(
              samplesRef.current.length,
              CAPTURE_TARGET_SAMPLES.face
            );
            setBpm(median);
            setCaptureProgress(progress);

            if (
              median !== null &&
              samplesRef.current.length >= CAPTURE_TARGET_SAMPLES.face
            ) {
              runIdRef.current += 1;
              teardownMediaAndSession();
              setCapturedBpm(median);
              setCapturedAt(new Date().toISOString());
              setCaptureProgress(100);
              updateStatus("captured");
              setGuidance("Spot check complete — camera turned off automatically.");
              return;
            }

            updateStatus("measuring");
            setGuidance(
              "Signal locked — hold still while capturing a calm median reading."
            );
            return;
          }

          const lastGoodAt = lastGoodAtRef.current;
          const withinDipTolerance =
            samplesRef.current.length > 0 &&
            lastGoodAt !== null &&
            nowMs - lastGoodAt < FACE_DIP_TOLERANCE_MS;

          if (withinDipTolerance) {
            setBpm(computeMedianBpm(samplesRef.current));
            updateStatus("measuring");
            setGuidance("Hold still — stabilizing signal...");
            return;
          }

          // Signal remained poor beyond dip tolerance or has not locked yet.
          samplesRef.current = [];
          lastGoodAtRef.current = null;
          setBpm(null);
          setCaptureProgress(0);

          if (snapshot.status === "degraded") {
            updateStatus("degraded");
            setGuidance(
              snapshot.guidance.message ||
                "Low optical signal — face an even light source and reduce movement."
            );
          } else {
            updateStatus("warming_up");
            setGuidance(
              snapshot.guidance.message ||
                "Collecting ~10s optical window — keep your face centred and still."
            );
          }
        } catch (pollErr) {
          const msg = formatCameraError(
            pollErr,
            "Unable to read optical pulse metrics."
          );
          teardownMediaAndSession();
          updateStatus("error");
          setBpm(null);
          setCaptureProgress(0);
          setError(msg);
          setGuidance(msg);
        }
      };

      pollOnce();
      pollTimerRef.current = setInterval(pollOnce, POLL_INTERVAL_MS);
    } catch (err) {
      if (localSession) {
        void localSession.dispose().catch(() => {});
      }
      stopMediaTracks(localStream);
      if (runIdRef.current !== currentRunId) {
        return;
      }
      teardownMediaAndSession();
      const msg = formatCameraError(
        err,
        "Unable to start face camera rPPG on this device."
      );
      setIsStarting(false);
      updateStatus("error");
      setBpm(null);
      setCaptureProgress(0);
      setConfidence(null);
      setSignalQuality(null);
      setError(msg);
      setGuidance(msg);
    }
  }, [teardownMediaAndSession, updateStatus]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      teardownMediaAndSession();
    };
  }, [teardownMediaAndSession]);

  const isActive =
    status === "starting" ||
    status === "warming_up" ||
    status === "measuring" ||
    status === "degraded";

  return {
    videoRef,
    status,
    isActive,
    isStarting,
    isCaptured: status === "captured",
    bpm,
    capturedBpm,
    capturedAt,
    captureProgress,
    confidence,
    signalQuality,
    guidance,
    error,
    start,
    stop,
  };
}
