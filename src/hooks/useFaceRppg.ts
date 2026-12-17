"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RppgSession } from "@elata-biosciences/rppg-web";
import {
  createRppgAdapterSource,
  formatCameraError,
  normalizeWasmModuleExport,
  sanitizeOpticalBpm,
  toQualityPercent,
  type FaceRppgStatus,
} from "@/lib/optical-pulse-utils";

const POLL_INTERVAL_MS = 500;
const IDLE_GUIDANCE =
  "Tap Start Face Check to preview contactless pulse sensing locally via your front camera (never uploaded).";

export interface UseFaceRppgResult {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: FaceRppgStatus;
  isActive: boolean;
  isStarting: boolean;
  bpm: number | null;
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

  const [status, setStatus] = useState<FaceRppgStatus>("idle");
  const [isStarting, setIsStarting] = useState(false);
  const [bpm, setBpm] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [signalQuality, setSignalQuality] = useState<number | null>(null);
  const [guidance, setGuidance] = useState<string>(IDLE_GUIDANCE);
  const [error, setError] = useState<string | null>(null);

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
    setStatus("idle");
    setBpm(null);
    setConfidence(null);
    setSignalQuality(null);
    setError(null);
    setGuidance(IDLE_GUIDANCE);
  }, [teardownMediaAndSession]);

  const start = useCallback(async () => {
    runIdRef.current += 1;
    const currentRunId = runIdRef.current;
    teardownMediaAndSession();

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus("error");
      setIsStarting(false);
      setBpm(null);
      setError(
        "Face camera rPPG requires HTTPS (or localhost) and a browser with webcam support."
      );
      setGuidance("Open PulsePass over HTTPS to test local camera pulse preview.");
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) {
      setStatus("error");
      setError("Camera preview surface is not ready yet. Please try again.");
      return;
    }

    setIsStarting(true);
    setStatus("starting");
    setError(null);
    setBpm(null);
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

      // Ensure video metadata & playback are ready before MediaPipeFrameSource sizes its canvas.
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
        setStatus("error");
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
      setStatus("warming_up");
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
            setStatus("error");
            setBpm(null);
            setError(failMsg);
            setGuidance(failMsg);
            return;
          }

          const validBpm = sanitizeOpticalBpm(
            snapshot.publishBpm,
            snapshot.canPublish
          );
          setBpm(validBpm);

          if (validBpm !== null) {
            setStatus("measuring");
            setGuidance(
              snapshot.guidance.message ||
                "Signal locked — stay still in even light for steady readings."
            );
          } else if (snapshot.status === "degraded") {
            setStatus("degraded");
            setGuidance(
              snapshot.guidance.message ||
                "Low optical signal — face an even light source and reduce movement."
            );
          } else {
            setStatus("warming_up");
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
          setStatus("error");
          setBpm(null);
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
      setStatus("error");
      setBpm(null);
      setConfidence(null);
      setSignalQuality(null);
      setError(msg);
      setGuidance(msg);
    }
  }, [teardownMediaAndSession]);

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
    bpm,
    confidence,
    signalQuality,
    guidance,
    error,
    start,
    stop,
  };
}
