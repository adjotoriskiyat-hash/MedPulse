"use client";

import { useMemo } from "react";
import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import {
  getIncompatibleDrugsForPatient,
  WATCHLIST_DISCLAIMER,
} from "@/lib/drug-rules";
import type { IncompatibleDrugGroup, PatientProfile } from "@/lib/types";

interface ConditionWatchlistCardProps {
  patient: PatientProfile;
  onInspectDrug: (drugName: string) => void;
}

const FACTOR_BADGE_META: Record<
  IncompatibleDrugGroup["factorType"],
  { prefix: string; badgeClass: string }
> = {
  allergy: {
    prefix: "Allergy",
    badgeClass: "bg-[#DC2626] text-white",
  },
  condition: {
    prefix: "Condition",
    badgeClass: "bg-[#123B43] text-white",
  },
  medication: {
    prefix: "Active Med",
    badgeClass: "bg-[#087E83] text-white",
  },
};

export function ConditionWatchlistCard({
  patient,
  onInspectDrug,
}: ConditionWatchlistCardProps) {
  const groups = useMemo(
    () => getIncompatibleDrugsForPatient(patient),
    [patient]
  );

  return (
    <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
            Incompatible Drugs for {patient.name}&apos;s Profile
          </h3>
          <p className="mt-1 text-xs text-[#6D8185]">
            Proactive offline watchlist generated from recorded allergies, chronic
            conditions, and active medications. Tap any medicine chip to run a full
            check.
          </p>
        </div>
        <span className="rounded-full bg-[#DCEFEB] px-2.5 py-1 text-[11px] font-semibold text-[#123B43]">
          {groups.length} Watchlist Group{groups.length === 1 ? "" : "s"} · Offline-Ready
        </span>
      </div>

      {groups.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[#F5F8F7] p-3.5 text-xs text-[#6D8185]">
          No high-risk drug classes flagged from current vault entries. Update
          conditions or allergies in the Medical Vault to populate this watchlist.
        </p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {groups.map((group) => {
            const meta = FACTOR_BADGE_META[group.factorType];
            const isHigh = group.severity === "HIGH";
            return (
              <div
                key={group.id}
                className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 ${
                  isHigh
                    ? "border-[#DC2626]/25 bg-[#DC2626]/[0.03]"
                    : "border-[#F59E0B]/40 bg-[#FEF3C7]/35"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`max-w-full rounded-full px-2.5 py-0.5 text-[10px] font-bold break-words uppercase ${meta.badgeClass}`}
                    >
                      {meta.prefix}: {group.matchedFactor}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isHigh
                          ? "bg-[#DC2626]/10 text-[#DC2626]"
                          : "bg-[#FEF3C7] text-[#92400E]"
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      {group.severity} Risk
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs font-bold text-[#19343A]">
                    Avoid: {group.drugClass}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6D8185]">
                    {group.reason}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {group.exampleDrugs.map((drug) => (
                    <button
                      key={`${group.id}-${drug}`}
                      type="button"
                      onClick={() => onInspectDrug(drug)}
                      className="rounded-full border border-[#123B43]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#123B43] transition hover:border-[#087E83] hover:bg-[#DCEFEB]"
                    >
                      {drug}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-4 flex items-center gap-1.5 rounded-xl bg-[#F5F8F7] px-3 py-2 text-[11px] font-medium text-[#6D8185]">
        <Info className="h-3.5 w-3.5 shrink-0 text-[#087E83]" aria-hidden="true" />
        {WATCHLIST_DISCLAIMER}
      </p>
    </div>
  );
}
