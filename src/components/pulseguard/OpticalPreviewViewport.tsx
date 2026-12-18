"use client";

import type { RefObject } from "react";
import { Activity, Camera, Flashlight } from "lucide-react";
import {
  buildWaveformPoints,
  type FingertipTorchState,
} from "@/lib/optical-pulse-utils";

interface OpticalPreviewViewportProps {
  mode: "face" | "fingertip";
  videoRef: RefObject<HTMLVideoElement | null>;
  fingertipVideoRef: RefObject<HTMLVideoElement | null>;
  faceActive: boolean;
  fingertipActive: boolean;
  showAlignmentHint?: boolean;
  waveform: readonly number[];
  torchState: FingertipTorchState;
}

export function OpticalPreviewViewport({
  mode,
  videoRef,
  fingertipVideoRef,
  faceActive,
  fingertipActive,
  showAlignmentHint = false,
  waveform,
  torchState,
}: OpticalPreviewViewportProps) {
  if (mode === "face") {
    return (
      <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-[#DCE6E4] bg-[#123B43]">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={`h-full w-full -scale-x-100 object-cover transition-opacity ${
            faceActive ? "opacity-100" : "opacity-0"
          }`}
        />
        {!faceActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#087E83]/30 text-white">
              <Camera className="h-5 w-5" />
            </div>
            <p className="text-xs font-semibold text-white">
              Front camera preview (mirrored)
            </p>
            <p className="max-w-[220px] text-[11px] text-[#CFE4E4]">
              Runs locally in your browser via WebAssembly — frames never leave your device.
            </p>
          </div>
        )}
        {faceActive && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-[#123B43]/85 px-2.5 py-0.5 text-[10px] font-semibold text-white">
            On-device preview
          </span>
        )}
      </div>
    );
  }

  const points = buildWaveformPoints(waveform, 280, 88, 8);

  return (
    <div className="flex min-h-[11rem] w-full flex-col justify-between gap-2 rounded-xl border border-[#DCE6E4] bg-[#123B43] p-3.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#CFE4E4]">
          <Activity className="h-3.5 w-3.5 text-[#5EEAD4]" />
          Live optical PPG waveform
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            torchState === "blackout"
              ? "bg-[#DC2626] text-white"
              : torchState === "retrying"
                ? "bg-[#FEF3C7] text-[#92400E]"
                : "bg-white/10 text-[#E2F1F0]"
          }`}
        >
          <Flashlight className="h-3 w-3 shrink-0" />
          {torchState === "active"
            ? "Flash active"
            : torchState === "retrying"
              ? "Restoring flash..."
              : torchState === "blackout"
                ? "Flash auto-dimmed"
                : torchState === "unsupported"
                  ? "No torch (bright light)"
                  : "Rear camera + flash"}
        </span>
      </div>

      {/* Compact live rear-lens alignment swatch so multi-lens phone users see warm red coverage */}
      <div className="flex items-center gap-2.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5">
        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-white/25 bg-[#0A252A]">
          <video
            ref={fingertipVideoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover transition-opacity ${
              fingertipActive ? "opacity-100" : "opacity-0"
            }`}
          />
          {!fingertipActive && (
            <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-[#94B8B8]">
              LENS
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 text-[11px] leading-snug">
          <p className="font-semibold text-white">
            {showAlignmentHint
              ? "Adjust finger until swatch turns warm red"
              : fingertipActive
                ? "Active lens view — aim for solid warm red glow"
                : "Lens alignment swatch (active while measuring)"}
          </p>
          <p className="truncate text-[10px] text-[#CFE4E4]">
            Multi-lens phones: lightly cover top/main lens + flash.
          </p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center">
        {points ? (
          <svg
            viewBox="0 0 280 88"
            className="h-20 w-full overflow-visible"
            role="img"
            aria-label="Live fingertip optical pulse waveform"
          >
            <line
              x1="0"
              y1="44"
              x2="280"
              y2="44"
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="4 4"
            />
            <polyline
              fill="none"
              stroke="#5EEAD4"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          </svg>
        ) : (
          <p className="max-w-[240px] py-2 text-center text-[11px] text-[#CFE4E4]">
            {fingertipActive
              ? "Waiting for rear camera optical pulse samples..."
              : "Cover your phone's rear lens & flash gently with a fingertip to see live pulse waves."}
          </p>
        )}
      </div>
    </div>
  );
}
