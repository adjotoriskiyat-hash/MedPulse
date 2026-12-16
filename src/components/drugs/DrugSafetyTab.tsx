"use client";

import { useEffect, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { getLocalAudits } from "@/lib/db";
import { evaluateDrugSafety } from "@/lib/drug-rules";
import type { AuditEventRecord, DrugLookupResult, PatientProfile } from "@/lib/types";
import { DrugResultPanel } from "./DrugResultPanel";

interface DrugSafetyTabProps {
  patient: PatientProfile;
  isOffline: boolean;
}

const QUICK_TEST_DRUGS = ["Amoxicillin", "Ibuprofen", "Propranolol", "Paracetamol"];

export function DrugSafetyTab({ patient, isOffline }: DrugSafetyTabProps) {
  const [query, setQuery] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<DrugLookupResult | null>(null);
  const [audits, setAudits] = useState<AuditEventRecord[]>([]);

  useEffect(() => {
    let active = true;
    const loadAudits = async () => {
      const local = await getLocalAudits(patient.patientId);
      if (active) setAudits(local);
      if (!isOffline) {
        try {
          const res = await fetch(
            `/api/audit-events?patientId=${encodeURIComponent(patient.patientId)}`
          );
          if (res.ok) {
            const data = (await res.json()) as { events: AuditEventRecord[] };
            if (active && data.events.length > 0) setAudits(data.events);
          }
        } catch {
          // Keep offline cache.
        }
      }
    };
    void loadAudits();
    return () => {
      active = false;
    };
  }, [patient.patientId, isOffline]);

  const runCheck = async (drugName: string) => {
    const trimmed = drugName.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setChecking(true);

    const localResult = evaluateDrugSafety(trimmed, patient);
    if (isOffline) {
      setResult({ ...localResult, openFda: { status: "skipped_offline" } });
      setChecking(false);
      return;
    }

    try {
      const response = await fetch("/api/drugs/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          patientId: patient.patientId,
          patientSnapshot: {
            allergies: patient.allergies,
            chronicConditions: patient.chronicConditions,
            medications: patient.medications,
          },
          includeOpenFda: true,
        }),
      });
      setResult(
        response.ok
          ? ((await response.json()) as DrugLookupResult)
          : { ...localResult, openFda: { status: "unavailable" } }
      );
    } catch {
      setResult({ ...localResult, openFda: { status: "unavailable" } });
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[#0F292E]/10 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-[#0F292E]">Drug Safety Guard</h2>
        <p className="mt-1 text-xs text-[#0F292E]/75">
          Screens against {patient.name}&apos;s allergies ({patient.allergies.join(", ") || "none"}) and
          conditions ({patient.chronicConditions.join(", ") || "none"}) offline first, with optional
          OpenFDA Drug Label enrichment when online.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCheck(query);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#0F292E]/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter medication (e.g., Amoxicillin, Ibuprofen, Propranolol)..."
              className="w-full rounded-xl border border-[#0F292E]/20 bg-[#F6F8F7] py-2 pr-3 pl-9 text-sm text-[#0F292E]"
            />
          </div>
          <button
            type="submit"
            disabled={checking || !query.trim()}
            className="rounded-xl bg-[#0D5C63] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0a4b51] disabled:opacity-60"
          >
            {checking ? "Checking…" : "Check Safety"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#0F292E]/60">Quick test:</span>
          {QUICK_TEST_DRUGS.map((drug) => (
            <button
              key={drug}
              type="button"
              onClick={() => void runCheck(drug)}
              className="rounded-full border border-[#0F292E]/15 bg-[#F6F8F7] px-2.5 py-1 text-xs font-medium text-[#0F292E] hover:border-[#0D5C63] hover:text-[#0D5C63]"
            >
              {drug}
            </button>
          ))}
        </div>

        {result && (
          <DrugResultPanel
            patientId={patient.patientId}
            result={result}
            isOffline={isOffline}
            onOverrideRecorded={(event) => setAudits((prev) => [event, ...prev])}
          />
        )}
      </div>

      {audits.length > 0 && (
        <div className="rounded-2xl border border-[#0F292E]/10 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0F292E]">
            <ShieldCheck className="h-4 w-4 text-[#0D5C63]" />
            Clinician Override Audit Log
          </h3>
          <ul className="mt-3 space-y-2 text-xs">
            {audits.map((event) => (
              <li key={event.id} className="rounded-lg bg-[#F6F8F7] p-3">
                <p className="font-bold text-[#0F292E]">
                  {event.medicationQueried} — Overridden by {event.clinicianName} (
                  {event.clinicianRole})
                </p>
                <p className="mt-0.5 text-[#0F292E]/80">Reason: {event.overrideReason}</p>
                <p className="mt-0.5 text-[11px] text-[#0F292E]/60">
                  {new Date(event.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
