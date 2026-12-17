"use client";

import { useCallback, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Fingerprint,
  Info,
  ShieldCheck,
  Watch,
} from "lucide-react";
import { useFaceRppg } from "@/hooks/useFaceRppg";
import { useFingertipPpg } from "@/hooks/useFingertipPpg";
import {
  getFaceStatusBadge,
  getFingertipStatusBadge,
} from "@/lib/optical-pulse-utils";
import { OpticalPreviewViewport } from "./OpticalPreviewViewport";
import { OpticalReadoutPanel } from "./OpticalReadoutPanel";

type PreviewMode = "face" | "fingertip";

export function OpticalPulsePreviewCard() {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("face");
  const face = useFaceRppg();
  const fingertip = useFingertipPpg();

  const stopAll = useCallback(() => {
    face.stop();
    fingertip.stop();
  }, [face, fingertip]);

  const handleToggleExpanded = () => {
    if (expanded) {
      stopAll();
      setExpanded(false);
    } else {
      setExpanded(true);
    }
  };

  const handleSelectMode = (nextMode: PreviewMode) => {
    if (nextMode === mode) return;
    stopAll();
    setMode(nextMode);
  };
  const isFace = mode === "face";
  const isActive = isFace ? face.isActive : fingertip.isActive;
  const isStarting = isFace ? face.isStarting : fingertip.isStarting;
  const isCaptured = isFace ? face.isCaptured : fingertip.isCaptured;
  const badge = isFace
    ? getFaceStatusBadge(face.status)
    : getFingertipStatusBadge(fingertip.status, fingertip.qualityGood);
  const qualitySummary = isFace
    ? face.confidence !== null
      ? `Confidence ${face.confidence}%${face.signalQuality !== null ? ` · Signal ${face.signalQuality}%` : ""}`
      : null
    : fingertip.isActive || fingertip.isCaptured
      ? fingertip.qualityLabel
      : null;

  const handleStartOrStop = () => {
    if (isActive || isStarting) {
      stopAll();
      return;
    }
    if (isFace) {
      fingertip.stop();
      void face.start();
    } else {
      face.stop();
      void fingertip.start();
    }
  };

  return (
    <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F8F7] text-[#087E83]">
            <Watch className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#19343A]">
              Live Optical Pulse Preview (Optional · Hardware Concept)
            </h3>
            <p className="mt-0.5 text-xs text-[#6D8185]">
              Previews the planned PulseGuard wristband locally on-device — camera video is never uploaded.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleExpanded}
          aria-expanded={expanded}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#123B43] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#19343A] sm:w-auto"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Hide Preview
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Try Optional Camera Pulse Preview
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 space-y-3.5 border-t border-[#DCE6E4] pt-4">
          <div
            role="tablist"
            aria-label="Optical pulse sensor mode"
            className="flex w-full flex-wrap gap-1.5 rounded-xl border border-[#DCE6E4] bg-[#F5F8F7] p-1 sm:inline-flex sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isFace}
              onClick={() => handleSelectMode("face")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isFace
                  ? "bg-[#087E83] text-white shadow-xs"
                  : "text-[#19343A] hover:bg-[#DCEFEB]"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Face Camera (Laptop / Phone)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isFace}
              onClick={() => handleSelectMode("fingertip")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                !isFace
                  ? "bg-[#087E83] text-white shadow-xs"
                  : "text-[#19343A] hover:bg-[#DCEFEB]"
              }`}
            >
              <Fingerprint className="h-3.5 w-3.5" />
              Fingertip + Flash (Phone)
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-[1.15fr_1fr]">
            <OpticalPreviewViewport
              mode={mode}
              videoRef={face.videoRef}
              fingertipVideoRef={fingertip.videoRef}
              faceActive={face.isActive}
              fingertipActive={fingertip.isActive}
              showAlignmentHint={fingertip.showAlignmentHint}
              waveform={fingertip.waveform}
              torchSupported={fingertip.torchSupported}
            />
            <OpticalReadoutPanel
              mode={mode}
              badge={badge}
              qualitySummary={qualitySummary}
              bpm={isFace ? (face.capturedBpm ?? face.bpm) : (fingertip.capturedBpm ?? fingertip.bpm)}
              capturedAt={isFace ? face.capturedAt : fingertip.capturedAt}
              captureProgress={isFace ? face.captureProgress : fingertip.captureProgress}
              guidance={isFace ? face.guidance : fingertip.guidance}
              error={isFace ? face.error : fingertip.error}
              isActive={isActive}
              isStarting={isStarting}
              isCaptured={isCaptured}
              onStartOrStop={handleStartOrStop}
            />
          </div>

          <div className="space-y-1.5 text-[11px] text-[#6D8185]">
            <p className="flex items-start gap-1.5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087E83]" />
              <span>
                Camera preview measures Heart Rate (BPM) only. SpO₂ and Blood Pressure require dedicated PulseGuard wearable hardware (test via the Scenario Simulator above).
              </span>
            </p>
            <p className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087E83]" />
              <span>
                Experimental hardware preview — not clinically validated, not for diagnosis, and never triggers emergency alarms.
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
