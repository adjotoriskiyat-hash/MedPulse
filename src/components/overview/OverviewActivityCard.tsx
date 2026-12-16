"use client";

import type { AccessLogEntry, AuditEventRecord } from "@/lib/types";

interface OverviewActivityCardProps {
  recentLogs: AccessLogEntry[];
  recentAudits: AuditEventRecord[];
}

export function OverviewActivityCard({
  recentLogs,
  recentAudits,
}: OverviewActivityCardProps) {
  return (
    <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-[#19343A]">
        Recent Access &amp; Audit Activity
      </h3>
      {recentLogs.length === 0 && recentAudits.length === 0 ? (
        <p className="mt-2 text-xs text-[#6D8185]">
          Pass views and clinician drug-override audits will appear here automatically.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[#123B43]/10 text-xs">
          {recentLogs.map((log) => (
            <li
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <span className="font-medium text-[#19343A]">
                Pass{" "}
                <span className="font-mono font-bold text-[#087E83]">
                  {log.passCode}
                </span>{" "}
                ·{" "}
                {log.stage === "PIN_UNLOCK"
                  ? "Stage 2 PIN Unlocked"
                  : "Stage 1 Emergency Strip"}
              </span>
              <span className="text-[#6D8185]">
                {new Date(log.viewedAt).toLocaleString()}
              </span>
            </li>
          ))}
          {recentAudits.map((evt) => (
            <li
              key={evt.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <span className="font-medium text-[#19343A]">
                Override: <strong>{evt.medicationQueried}</strong> by{" "}
                {evt.clinicianName} ({evt.clinicianRole})
              </span>
              <span className="text-[#6D8185]">
                {new Date(evt.createdAt).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
