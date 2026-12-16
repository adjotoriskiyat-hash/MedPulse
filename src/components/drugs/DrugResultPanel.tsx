"use client";

import { AlertOctagon, Database, Info, ShieldAlert } from "lucide-react";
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
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-[#DC2626]">
                    CLINICAL CONFLICT DETECTED FOR &ldquo;{result.query}&rdquo;
                  </p>
                  {result.resolvedQuery && (
                    <p className="text-[11px] font-medium text-[#6D8185]">
                      Matched generic name:{" "}
                      <strong className="text-[#19343A]">{result.resolvedQuery}</strong>
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  {result.conflicts.length} Conflict{result.conflicts.length > 1 ? "s" : ""}
                </span>
              </div>

              {result.conflicts.map((conflict, idx) => (
                <div
                  key={`${conflict.ruleId}-${conflict.matchedTrigger}-${idx}`}
                  className="rounded-xl border border-[#DC2626]/20 bg-white p-3.5 text-xs text-[#19343A]"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        conflict.origin === "openfda"
                          ? "bg-[#087E83] text-white"
                          : "bg-[#123B43] text-white"
                      }`}
                    >
                      {conflict.origin === "openfda"
                        ? "Live OpenFDA Label Match"
                        : "Offline Rule"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        conflict.severity === "HIGH"
                          ? "bg-[#DC2626] text-white"
                          : "bg-[#FEF3C7] text-[#92400E]"
                      }`}
                    >
                      {conflict.severity}
                    </span>
                    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#DCEFEB] px-2 py-0.5 text-[10px] font-bold break-words text-[#123B43]">
                      <ShieldAlert className="h-3 w-3 shrink-0 text-[#087E83]" aria-hidden="true" />
                      {conflict.matchedTrigger}
                    </span>
                  </div>

                  <p className="mt-2 font-bold text-[#DC2626]">
                    {conflict.matchedCategory}
                  </p>
                  <p className="mt-1 leading-relaxed break-words text-[#19343A]">{conflict.reason}</p>
                  {conflict.excerpt && (
                    <blockquote className="mt-2 rounded-lg border-l-2 border-[#087E83] bg-[#F5F8F7] px-3 py-2 text-[11px] leading-relaxed break-words text-[#19343A]">
                      &ldquo;{conflict.excerpt}&rdquo;
                    </blockquote>
                  )}
                  <p className="mt-1.5 text-[11px] font-medium text-[#6D8185]">
                    Source: {conflict.sourceLabel}
                  </p>
                </div>
              ))}

              <ClinicianOverrideForm
                key={`${result.query}-${result.checkedAt}`}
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
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#19343A]">
                Screening Result for &ldquo;{result.query}&rdquo;
              </p>
              {result.resolvedQuery && (
                <p className="text-[11px] font-medium text-[#6D8185]">
                  Resolved generic name:{" "}
                  <strong className="text-[#19343A]">{result.resolvedQuery}</strong>
                </p>
              )}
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
              OpenFDA Live Label Screening
            </p>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#123B43] ring-1 ring-[#123B43]/15">
              {result.openFda.status.replace("_", " ")}
            </span>
          </div>
          {result.openFda.status === "matched" ? (
            <div className="mt-2 space-y-1 break-words text-[#19343A]">
              {result.openFda.genericName && (
                <p>
                  <strong>Generic:</strong> {result.openFda.genericName}
                  {result.openFda.brandName ? ` (${result.openFda.brandName})` : ""}
                </p>
              )}
              {result.openFda.pharmClasses && result.openFda.pharmClasses.length > 0 && (
                <p className="text-[#6D8185]">
                  <strong className="text-[#19343A]">Class:</strong>{" "}
                  {result.openFda.pharmClasses.join(", ")}
                </p>
              )}
              {result.openFda.boxedWarningSnippet && (
                <p className="text-[#DC2626]">
                  <strong>Boxed Warning:</strong> {result.openFda.boxedWarningSnippet}…
                </p>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-[#6D8185]">
              {result.openFda.status === "skipped_offline"
                ? "Offline mode active — local condition/allergy rules evaluated without network calls."
                : "OpenFDA label unavailable or no exact label returned; local safety rules remain active."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
