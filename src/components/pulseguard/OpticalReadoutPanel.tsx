"use client";

import {
  AlertCircle,
  Camera,
  Fingerprint,
  HeartPulse,
  Square,
} from "lucide-react";
import type { OpticalStatusBadge } from "@/lib/optical-pulse-utils";

interface OpticalReadoutPanelProps {
  mode: "face" | "fingertip";
  badge: OpticalStatusBadge;
  qualitySummary: string | null;
  bpm: number | null;
  guidance: string;
  error: string | null;
  isActive: boolean;
  isStarting: boolean;
  onStartOrStop: () => void;
}

const BADGE_TONE_CLASSES: Record<OpticalStatusBadge["tone"], string> = {
  good: "bg-[#DCFCE7] text-[#15803D]",
  active: "bg-[#FEF3C7] text-[#92400E]",
  error: "bg-[#FEE2E2] text-[#B91C1C]",
  idle: "border border-[#DCE6E4] bg-white text-[#19343A]",
};

export function OpticalReadoutPanel({
  mode,
  badge,
  qualitySummary,
  bpm,
  guidance,
  error,
  isActive,
  isStarting,
  onStartOrStop,
}: OpticalReadoutPanelProps) {
  const isFace = mode === "face";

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

        <div className="flex items-baseline gap-2">
          <HeartPulse className="h-5 w-5 text-[#087E83]" />
          <span className="text-3xl font-extrabold tracking-tight text-[#123B43]">
            {bpm !== null ? bpm : "--"}
          </span>
          <span className="text-xs font-semibold text-[#6D8185]">BPM (Preview)</span>
        </div>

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
