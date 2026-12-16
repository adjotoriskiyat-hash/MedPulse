"use client";

import { useEffect, useState } from "react";
import { Clock, Search, ShieldCheck } from "lucide-react";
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
    <section className="space-y-5">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#19343A]">Medication Conflict Screening</h2>
            <p className="mt-1 text-xs text-[#6D8185]">
              Screens against <strong className="text-[#19343A]">{patient.name}&apos;s</strong>{" "}
              allergies ({patient.allergies.join(", ") || "none"}) and conditions (
              {patient.chronicConditions.join(", ") || "none"}) offline first, with optional OpenFDA enrichment.
            </p>
          </div>
          <span className="rounded-full bg-[#DCEFEB] px-2.5 py-1 text-[11px] font-semibold text-[#123B43]">
            {isOffline ? "Offline Rule Engine" : "Local Rules + OpenFDA"}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCheck(query);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-[#6D8185]" />
            <input
              aria-label="Medication name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter medication (e.g., Amoxicillin, Ibuprofen, Propranolol)…"
              className="w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] py-2.5 pr-3 pl-10 text-sm text-[#19343A]"
            />
          </div>
          <button
            type="submit"
            disabled={checking || !query.trim()}
            className="rounded-xl bg-[#087E83] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
          >
            {checking ? "Checking…" : "Check Safety"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#6D8185]">Quick test:</span>
          {QUICK_TEST_DRUGS.map((drug) => (
            <button
              key={drug}
              type="button"
              onClick={() => void runCheck(drug)}
              className="rounded-full border border-[#123B43]/15 bg-[#F5F8F7] px-3 py-1 text-xs font-medium text-[#19343A] transition hover:border-[#087E83] hover:bg-[#DCEFEB]/60 hover:text-[#123B43]"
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

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
            <ShieldCheck className="h-4 w-4 text-[#087E83]" />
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
              <li key={event.id} className="rounded-xl border border-[#123B43]/10 bg-[#F5F8F7] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#19343A]">
                    {event.medicationQueried} — {event.clinicianName}{" "}
                    <span className="font-normal text-[#6D8185]">({event.clinicianRole})</span>
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#6D8185]">
                    <Clock className="h-3 w-3" />
                    {new Date(event.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1.5 text-[#19343A]">Rationale: {event.overrideReason}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
