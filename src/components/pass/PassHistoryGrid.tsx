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
  const statusPill = (status: ClinicPassSummary["status"]) => {
    if (status === "active") return "bg-[#DCFCE7] text-[#15803D]";
    if (status === "expired") return "bg-[#FEF3C7] text-[#92400E]";
    return "bg-[#DC2626]/10 text-[#DC2626]";
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#19343A]">Issued Passes</h3>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </div>
        <ul className="mt-3 space-y-2 text-xs">
          {passes.length === 0 ? (
            <li className="rounded-xl bg-[#F5F8F7] p-3 text-[#6D8185]">
              No Clinic Passes generated yet.
            </li>
          ) : (
            passes.map((p) => (
              <li
                key={p.passId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#19343A]">{p.passCode}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusPill(p.status)}`}>
                      {p.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6D8185]">
                    Expires {new Date(p.expiresAt).toLocaleTimeString()}
                  </p>
                </div>
                {p.status === "active" && (
                  <button
                    type="button"
                    onClick={() => onRevoke(p.passId)}
                    className="rounded-lg border border-[#DC2626]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#DC2626]/5"
                  >
                    Revoke Pass
                  </button>
                )}
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-[#19343A]">Pass Access History</h3>
        <ul className="mt-3 space-y-2 text-xs">
          {accessLogs.length === 0 ? (
            <li className="rounded-xl bg-[#F5F8F7] p-3 text-[#6D8185]">
              Views appear here as soon as a clinician scans or unlocks your QR pass.
            </li>
          ) : (
            accessLogs.map((log) => (
              <li
                key={log.id}
                className="rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-[#19343A]">
                    <span className="font-mono text-[#087E83]">{log.passCode}</span> ·{" "}
                    {log.stage === "PIN_UNLOCK"
                      ? "Stage 2 PIN Unlocked"
                      : "Stage 1 Emergency Strip"}
                  </span>
                  <span className="rounded-full bg-[#DCEFEB] px-2 py-0.5 text-[10px] font-semibold text-[#123B43]">
                    {log.stage === "PIN_UNLOCK" ? "Stage 2" : "Stage 1"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#6D8185]">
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
