"use client";

import { AlertOctagon, Database, Info } from "lucide-react";
import { NO_CONFLICT_DISCLAIMER } from "@/lib/drug-rules";
import type { AuditEventRecord, DrugLookupResult } from "@/lib/types";
import { ClinicianOverrideForm } from "./ClinicianOverrideForm";

interface DrugResultPanelProps {
  patientId: string;
  result: DrugLookupResult;
  isOffline: boolean;
  onOverrideRecorded: (event: AuditEventRecord) => void;
}

export function DrugResultPanel({
  patientId,
  result,
  isOffline,
  onOverrideRecorded,
}: DrugResultPanelProps) {
  return (
    <div className="mt-5 space-y-3">
      {result.hasConflicts ? (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/[0.04] p-4"
        >
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            <div className="flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-[#DC2626]">
                  CLINICAL CONFLICT DETECTED FOR &ldquo;{result.query}&rdquo;
                </p>
                <span className="rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  {result.conflicts.length} Conflict{result.conflicts.length > 1 ? "s" : ""}
                </span>
              </div>
              {result.conflicts.map((conflict) => (
                <div
                  key={`${conflict.ruleId}-${conflict.matchedTrigger}`}
                  className="rounded-xl border border-[#DC2626]/20 bg-white p-3.5 text-xs text-[#19343A]"
                >
                  <p className="font-bold text-[#DC2626]">
                    {conflict.matchedCategory} ({conflict.matchedTrigger})
                  </p>
                  <p className="mt-1 leading-relaxed">{conflict.reason}</p>
                  <p className="mt-1.5 text-[11px] font-medium text-[#6D8185]">
                    Source: {conflict.sourceLabel}
                  </p>
                </div>
              ))}
              <ClinicianOverrideForm
                patientId={patientId}
                medicationQueried={result.query}
                matchedRuleIds={result.conflicts.map((c) => c.ruleId)}
                isOffline={isOffline}
                onRecorded={onOverrideRecorded}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#087E83]/30 bg-[#DCEFEB]/50 p-4">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#087E83]" />
            <div>
              <p className="text-sm font-bold text-[#19343A]">
                Screening Result for &ldquo;{result.query}&rdquo;
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#19343A]">
                {NO_CONFLICT_DISCLAIMER}
              </p>
            </div>
          </div>
        </div>
      )}

      {result.openFda && (
        <div className="rounded-xl border border-[#123B43]/10 bg-[#F5F8F7] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-bold text-[#19343A]">
              <Database className="h-3.5 w-3.5 text-[#087E83]" />
              OpenFDA Drug Label Enrichment
            </p>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#123B43] ring-1 ring-[#123B43]/15">
              {result.openFda.status.replace("_", " ")}
            </span>
          </div>
          {result.openFda.status === "matched" ? (
            <div className="mt-2 space-y-1 text-[#19343A]">
              {result.openFda.genericName && (
                <p>
                  <strong>Generic:</strong> {result.openFda.genericName}
                  {result.openFda.brandName ? ` (${result.openFda.brandName})` : ""}
                </p>
              )}
              {result.openFda.boxedWarningSnippet && (
                <p className="text-[#DC2626]">
                  <strong>Boxed Warning:</strong> {result.openFda.boxedWarningSnippet}…
                </p>
              )}
              {result.openFda.warningsSnippet && (
                <p className="text-[#6D8185]">{result.openFda.warningsSnippet}…</p>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-[#6D8185]">
              {result.openFda.status === "skipped_offline"
                ? "Offline mode active — local rules evaluated without external network calls."
                : "OpenFDA enrichment unavailable or no exact label returned; local safety rules remain authoritative."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
