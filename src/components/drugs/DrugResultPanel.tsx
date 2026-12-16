"use client";

import { AlertOctagon, Info } from "lucide-react";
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
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/5 p-4"
        >
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            <div className="flex-1 space-y-2">
              <p className="text-sm font-extrabold text-[#DC2626]">
                CLINICAL CONFLICT DETECTED FOR &ldquo;{result.query}&rdquo;
              </p>
              {result.conflicts.map((conflict) => (
                <div
                  key={`${conflict.ruleId}-${conflict.matchedTrigger}`}
                  className="rounded-lg bg-white p-3 text-xs text-[#0F292E]"
                >
                  <p className="font-bold text-[#DC2626]">
                    {conflict.matchedCategory} ({conflict.matchedTrigger})
                  </p>
                  <p className="mt-1">{conflict.reason}</p>
                  <p className="mt-1 text-[11px] font-medium text-[#0F292E]/65">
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
        <div className="rounded-xl border border-[#0D5C63]/30 bg-[#0D5C63]/5 p-4">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#0D5C63]" />
            <div>
              <p className="text-sm font-bold text-[#0F292E]">
                Result for &ldquo;{result.query}&rdquo;
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#0F292E]">
                {NO_CONFLICT_DISCLAIMER}
              </p>
            </div>
          </div>
        </div>
      )}

      {result.openFda && (
        <div className="rounded-xl border border-[#0F292E]/10 bg-[#F6F8F7] p-3.5 text-xs">
          <p className="font-bold text-[#0F292E]">
            OpenFDA Drug Label Enrichment ({result.openFda.status.replace("_", " ")})
          </p>
          {result.openFda.status === "matched" ? (
            <div className="mt-1 space-y-1 text-[#0F292E]/80">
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
              {result.openFda.warningsSnippet && <p>{result.openFda.warningsSnippet}…</p>}
            </div>
          ) : (
            <p className="mt-1 text-[#0F292E]/70">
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
