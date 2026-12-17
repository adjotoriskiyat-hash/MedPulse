"use client";

import type { RefObject } from "react";
import { Activity, Camera, Flashlight } from "lucide-react";
import { buildWaveformPoints } from "@/lib/optical-pulse-utils";

interface OpticalPreviewViewportProps {
  mode: "face" | "fingertip";
  videoRef: RefObject<HTMLVideoElement | null>;
  faceActive: boolean;
  fingertipActive: boolean;
  waveform: readonly number[];
  torchSupported: boolean | null;
}

export function OpticalPreviewViewport({
  mode,
  videoRef,
  faceActive,
  fingertipActive,
  waveform,
  torchSupported,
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

  const points = buildWaveformPoints(waveform, 280, 96, 10);

  return (
    <div className="flex h-44 w-full flex-col justify-between rounded-xl border border-[#DCE6E4] bg-[#123B43] p-3.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#CFE4E4]">
          <Activity className="h-3.5 w-3.5 text-[#5EEAD4]" />
          Live optical PPG waveform
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#E2F1F0]">
          <Flashlight className="h-3 w-3 text-[#5EEAD4]" />
          {torchSupported === null
            ? "Rear camera + flash"
            : torchSupported
              ? "Flash active"
              : "No torch (bright light)"}
        </span>
      </div>

      <div className="flex flex-1 items-center justify-center py-1">
        {points ? (
          <svg
            viewBox="0 0 280 96"
            className="h-24 w-full overflow-visible"
            role="img"
            aria-label="Live fingertip optical pulse waveform"
          >
            <line
              x1="0"
              y1="48"
              x2="280"
              y2="48"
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
          <p className="max-w-[230px] text-center text-[11px] text-[#CFE4E4]">
            {fingertipActive
              ? "Waiting for rear camera optical pulse samples..."
              : "Cover your phone's rear lens & flash gently with a fingertip to see live pulse waves."}
          </p>
        )}
      </div>
    </div>
  );
}
