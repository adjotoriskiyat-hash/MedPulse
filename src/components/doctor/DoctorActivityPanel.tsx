"use client";

import { ClipboardList, QrCode } from "lucide-react";
import type { AccessLogEntry, AuditEventRecord } from "@/lib/types";

interface DoctorActivityPanelProps {
  accessLogs: AccessLogEntry[];
  auditEvents: AuditEventRecord[];
}

export function DoctorActivityPanel({
  accessLogs,
  auditEvents,
}: DoctorActivityPanelProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
            <QrCode className="h-4 w-4 text-[#087E83]" />
            Authorised Pass Access Logs
          </h3>
          <span className="text-xs text-[#6D8185]">{accessLogs.length} recent</span>
        </div>
        {accessLogs.length === 0 ? (
          <p className="mt-3 rounded-xl bg-[#F5F8F7] p-3.5 text-xs text-[#6D8185]">
            No Clinic Pass views recorded yet for this patient.
          </p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {accessLogs.slice(0, 6).map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3"
              >
                <div>
                  <p className="font-semibold text-[#19343A]">
                    <span className="font-mono text-[#087E83]">{log.passCode}</span> ·{" "}
                    {log.stage === "PIN_UNLOCK"
                      ? "Stage 2 PIN Unlocked"
                      : "Stage 1 Emergency Strip"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6D8185]">
                    {new Date(log.viewedAt).toLocaleString()}
                  </p>
                </div>
                <span className="rounded-full bg-[#DCEFEB] px-2 py-0.5 text-[10px] font-semibold text-[#123B43]">
                  {log.stage === "PIN_UNLOCK" ? "Stage 2" : "Stage 1"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
            <ClipboardList className="h-4 w-4 text-[#087E83]" />
            Clinician Drug Override Audits
          </h3>
          <span className="text-xs text-[#6D8185]">{auditEvents.length} recent</span>
        </div>
        {auditEvents.length === 0 ? (
          <p className="mt-3 rounded-xl bg-[#F5F8F7] p-3.5 text-xs text-[#6D8185]">
            No clinician drug-conflict overrides recorded yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {auditEvents.slice(0, 6).map((evt) => (
              <li
                key={evt.id}
                className="rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3"
              >
                <p className="font-semibold text-[#19343A]">
                  {evt.medicationQueried} — {evt.clinicianName}{" "}
                  <span className="font-normal text-[#6D8185]">({evt.clinicianRole})</span>
                </p>
                <p className="mt-0.5 text-[#19343A]">{evt.overrideReason}</p>
                <p className="mt-1 text-[11px] text-[#6D8185]">
                  {new Date(evt.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
