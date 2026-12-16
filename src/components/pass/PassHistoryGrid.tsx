"use client";

import { RefreshCw } from "lucide-react";
import type { AccessLogEntry, ClinicPassSummary } from "@/lib/types";

interface PassHistoryGridProps {
  passes: ClinicPassSummary[];
  accessLogs: AccessLogEntry[];
  onRefresh: () => void;
  onRevoke: (passId: string) => void;
}

export function PassHistoryGrid({
  passes,
  accessLogs,
  onRefresh,
  onRevoke,
}: PassHistoryGridProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-[#0F292E]/10 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F292E]">Issued Passes</h3>
          <button
            type="button"
            onClick={onRefresh}
            className="text-xs font-semibold text-[#0D5C63] hover:underline"
          >
            <RefreshCw className="inline h-3 w-3" /> Refresh
          </button>
        </div>
        <ul className="mt-3 space-y-2 text-xs">
          {passes.length === 0 ? (
            <li className="text-[#0F292E]/60">No Clinic Passes generated yet.</li>
          ) : (
            passes.map((p) => (
              <li
                key={p.passId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6F8F7] p-2.5"
              >
                <div>
                  <p className="font-mono font-bold text-[#0F292E]">{p.passCode}</p>
                  <p className="text-[11px] text-[#0F292E]/65">
                    Expires {new Date(p.expiresAt).toLocaleTimeString()} · {p.status}
                  </p>
                </div>
                {p.status === "active" && (
                  <button
                    type="button"
                    onClick={() => onRevoke(p.passId)}
                    className="rounded-md border border-[#DC2626]/40 px-2 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#DC2626]/5"
                  >
                    Revoke Pass
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-[#0F292E]/10 bg-white p-4 shadow-xs">
        <h3 className="text-sm font-bold text-[#0F292E]">Pass Access Log</h3>
        <ul className="mt-3 space-y-2 text-xs">
          {accessLogs.length === 0 ? (
            <li className="text-[#0F292E]/60">
              Views appear here as soon as a clinician opens your QR pass.
            </li>
          ) : (
            accessLogs.map((log) => (
              <li key={log.id} className="rounded-lg bg-[#F6F8F7] p-2.5">
                <p className="font-semibold text-[#0F292E]">
                  {log.passCode} ·{" "}
                  {log.stage === "PIN_UNLOCK"
                    ? "Stage 2 PIN Unlocked"
                    : "Stage 1 Emergency Strip"}
                </p>
                <p className="text-[11px] text-[#0F292E]/65">
                  Pass ID: {log.passId.slice(0, 8)} ·{" "}
                  {new Date(log.viewedAt).toLocaleString()}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
