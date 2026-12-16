"use client";

import { Clock, ShieldCheck } from "lucide-react";
import type { AuditEventRecord } from "@/lib/types";

interface OverrideAuditTimelineProps {
  audits: AuditEventRecord[];
}

export function OverrideAuditTimeline({ audits }: OverrideAuditTimelineProps) {
  return (
    <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
          <ShieldCheck className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Clinician Override Audit Timeline
        </h3>
        <span className="text-xs text-[#6D8185]">{audits.length} recorded</span>
      </div>
      {audits.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[#F5F8F7] p-3.5 text-xs text-[#6D8185]">
          No clinician overrides logged yet. When a clinician overrides a high-risk drug
          conflict with a written rationale, it is recorded here and persisted to MongoDB.
        </p>
      ) : (
        <ol className="mt-3 space-y-2.5 border-l-2 border-[#DCEFEB] pl-4 text-xs">
          {audits.map((event) => (
            <li
              key={event.id}
              className="rounded-xl border border-[#123B43]/10 bg-[#F5F8F7] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#19343A]">
                  {event.medicationQueried} — {event.clinicianName}{" "}
                  <span className="font-normal text-[#6D8185]">
                    ({event.clinicianRole})
                  </span>
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#6D8185]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {new Date(event.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="mt-1.5 break-words text-[#19343A]">Rationale: {event.overrideReason}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
