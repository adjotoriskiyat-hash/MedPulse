"use client";

import { FlaskConical } from "lucide-react";

interface SimulationBannerProps {
  sessionId?: string;
  subtitle?: string;
}

/**
 * Electric Violet (#6D28D9) is reserved exclusively for SIMULATION / TEST MODE
 * so simulated vitals and alerts can never be mistaken for real clinical records.
 */
export function SimulationBanner({ sessionId, subtitle }: SimulationBannerProps) {
  return (
    <div
      role="status"
      className="rounded-xl border border-[#6D28D9] bg-[#6D28D9] px-4 py-3 text-white shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold tracking-wider uppercase">
              SIMULATION / TEST MODE
            </p>
            <p className="mt-0.5 text-xs text-white/95">
              {subtitle ??
                "Simulated telemetry only. Every reading and alert is tagged isSimulated: true and strictly isolated from real clinical history."}
            </p>
          </div>
        </div>
        {sessionId && (
          <span className="rounded-md bg-white/15 px-2.5 py-1 font-mono text-[11px] font-semibold">
            Session {sessionId.slice(0, 12)}
          </span>
        )}
      </div>
    </div>
  );
}
