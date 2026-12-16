"use client";

import { FlaskConical } from "lucide-react";

interface SimulationBannerProps {
  sessionId?: string;
  subtitle?: string;
}

/**
 * Uses Electric Violet (#6D28D9) exclusively reserved for SIMULATION / TEST MODE
 * so simulated vitals and alerts can never be confused with real clinical emergencies.
 */
export function SimulationBanner({ sessionId, subtitle }: SimulationBannerProps) {
  return (
    <div
      role="status"
      className="rounded-xl border-2 border-[#6D28D9] bg-[#6D28D9] px-4 py-3 text-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="h-5 w-5 shrink-0" />
          <div>
            <p className="text-xs font-extrabold tracking-wider uppercase">
              SIMULATION / TEST MODE
            </p>
            <p className="text-xs text-white/90">
              {subtitle ??
                "Simulated telemetry only. Every reading and alert is tagged isSimulated: true and isolated from real clinical history."}
            </p>
          </div>
        </div>
        {sessionId && (
          <span className="rounded-md bg-white/15 px-2.5 py-1 font-mono text-[11px] font-semibold">
            Session: {sessionId.slice(0, 12)}
          </span>
        )}
      </div>
    </div>
  );
}
