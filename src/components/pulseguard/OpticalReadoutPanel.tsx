"use client";

import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Fingerprint,
  HeartPulse,
  RotateCcw,
  Square,
} from "lucide-react";
import type { OpticalStatusBadge } from "@/lib/optical-pulse-utils";

interface OpticalReadoutPanelProps {
  mode: "face" | "fingertip";
  badge: OpticalStatusBadge;
  qualitySummary: string | null;
  bpm: number | null;
  capturedAt: string | null;
  captureProgress: number;
  guidance: string;
  error: string | null;
  isActive: boolean;
  isStarting: boolean;
  isCaptured: boolean;
  onStartOrStop: () => void;
}

const BADGE_TONE_CLASSES: Record<OpticalStatusBadge["tone"], string> = {
  good: "bg-[#DCFCE7] text-[#15803D]",
  active: "bg-[#FEF3C7] text-[#92400E]",
  error: "bg-[#FEE2E2] text-[#B91C1C]",
  idle: "border border-[#DCE6E4] bg-white text-[#19343A]",
};

function formatCapturedTime(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function OpticalReadoutPanel({
  mode,
  badge,
  qualitySummary,
  bpm,
  capturedAt,
  captureProgress,
  guidance,
  error,
  isActive,
  isStarting,
  isCaptured,
  onStartOrStop,
}: OpticalReadoutPanelProps) {
  const isFace = mode === "face";
  const capturedTime = formatCapturedTime(capturedAt);

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#DCE6E4] bg-[#F5F8F7] p-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${BADGE_TONE_CLASSES[badge.tone]}`}
          >
            {badge.label}
          </span>
          {qualitySummary && (
            <span className="text-[11px] font-semibold text-[#19343A]">
              {qualitySummary}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-baseline gap-2">
          <HeartPulse className="h-5 w-5 text-[#087E83]" />
          <span className="text-3xl font-extrabold tracking-tight text-[#123B43]">
            {bpm !== null ? bpm : "--"}
          </span>
          <span className="text-xs font-semibold text-[#6D8185]">
            {isCaptured ? "BPM (Median Spot Check)" : "BPM (Preview)"}
          </span>
        </div>

        {isActive && !isCaptured && captureProgress > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#19343A]">
              <span>Capturing median reading...</span>
              <span>{captureProgress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE6E4]">
              <div
                className="h-full rounded-full bg-[#087E83] transition-all duration-300"
                style={{ width: `${captureProgress}%` }}
              />
            </div>
          </div>
        )}

        {isCaptured && capturedTime && (
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#15803D]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Captured at {capturedTime} · Camera stopped</span>
          </p>
        )}

        <p className="text-xs leading-relaxed text-[#19343A]">{guidance}</p>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onStartOrStop}
        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition ${
          isActive || isStarting
            ? "bg-[#123B43] hover:bg-[#19343A]"
            : "bg-[#087E83] hover:bg-[#06686C]"
        }`}
      >
        {isStarting ? (
          <>
            <Square className="h-3.5 w-3.5" />
            Cancel Starting...
          </>
        ) : isActive ? (
          <>
            <Square className="h-3.5 w-3.5" />
            Stop Camera
          </>
        ) : isCaptured ? (
          <>
            <RotateCcw className="h-3.5 w-3.5" />
            Measure Again
          </>
        ) : isFace ? (
          <>
            <Camera className="h-3.5 w-3.5" />
            Start Face Check
          </>
        ) : (
          <>
            <Fingerprint className="h-3.5 w-3.5" />
            Start Fingertip Check
          </>
        )}
      </button>
    </div>
  );
}
