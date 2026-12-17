"use client";

import { BellRing, CheckCircle2, Clock } from "lucide-react";
import {
  formatResolutionLabel,
  getEscalationTrailChips,
} from "@/lib/alarm-escalation";
import type { PatientAlarmHistoryEntry } from "@/lib/types";

interface PatientAlarmHistoryCardProps {
  entries: PatientAlarmHistoryEntry[];
}

export function PatientAlarmHistoryCard({
  entries,
}: PatientAlarmHistoryCardProps) {
  const recent = entries.slice(0, 5);

  return (
    <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
            <BellRing className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
            Recent Alarm &amp; Escalation Activity
          </h3>
          <p className="mt-0.5 text-xs text-[#6D8185]">
            Last 5 simulated alarm events and emergency escalation trails for this profile
          </p>
        </div>
        <span className="rounded-full bg-[#6D28D9]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#6D28D9]">
          SIMULATION / TEST MODE
        </span>
      </div>

      {recent.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[#F5F8F7] p-4 text-xs text-[#6D8185]">
          No alarms recorded for this profile yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {recent.map((entry) => {
            const trail = getEscalationTrailChips(entry);
            const resolutionLabel = formatResolutionLabel(entry.resolution);
            const isActive = entry.resolution === "ACTIVE";

            return (
              <li
                key={entry.id}
                className={`rounded-xl border p-3.5 text-xs ${
                  isActive
                    ? "border-[#6D28D9]/50 bg-[#6D28D9]/[0.05]"
                    : "border-[#DCE6E4] bg-[#F5F8F7]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.isSimulated && (
                        <span className="rounded bg-[#6D28D9] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          TEST
                        </span>
                      )}
                      <span className="font-bold text-[#19343A]">
                        {entry.triggerReason}
                      </span>
                    </div>
                    <p className="flex items-center gap-1 text-[11px] text-[#6D8185]">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {new Date(entry.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isActive
                        ? "bg-[#6D28D9] text-white"
                        : "bg-[#DCFCE7] text-[#15803D]"
                    }`}
                  >
                    {!isActive && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                    {resolutionLabel}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {trail.map((step, idx) => (
                    <span key={step} className="inline-flex items-center gap-1.5">
                      {idx > 0 && <span className="text-[#6D8185]">→</span>}
                      <span className="rounded-md border border-[#DCE6E4] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#123B43]">
                        {step}
                      </span>
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
