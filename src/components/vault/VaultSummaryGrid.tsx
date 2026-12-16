"use client";

import { HeartPulse, Phone, Pill, ShieldAlert, Stethoscope } from "lucide-react";
import type { PatientProfile } from "@/lib/types";

interface VaultSummaryGridProps {
  patient: PatientProfile;
}

export function VaultSummaryGrid({ patient }: VaultSummaryGridProps) {
  return (
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/[0.04] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#DC2626]">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          Critical Allergies
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {patient.allergies.length > 0 ? (
            patient.allergies.map((allergy) => (
              <span
                key={allergy}
                className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white"
              >
                {allergy}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#6D8185]">No allergies documented</span>
          )}
        </div>

        <div className="mt-4 border-t border-[#DC2626]/15 pt-3">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#19343A]">
            <Stethoscope className="h-3.5 w-3.5 text-[#087E83]" aria-hidden="true" />
            Chronic Conditions
          </h4>
          <p className="mt-1 text-sm font-medium text-[#19343A]">
            {patient.chronicConditions.join(", ") || "None documented"}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#087E83]/20 bg-[#F5F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087E83]">
          <HeartPulse className="h-4 w-4" aria-hidden="true" />
          Smart Action Plan — {patient.smartActionPlan.title}
        </h3>
        <p className="mt-2 rounded-lg bg-[#DCEFEB]/75 px-3 py-1.5 text-xs font-semibold text-[#123B43]">
          Rescue Medication: {patient.smartActionPlan.rescueMedication}
        </p>
        <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#19343A]">
          {patient.smartActionPlan.immediateSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="rounded-xl border border-[#123B43]/10 bg-[#F5F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#19343A]">
          <Pill className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Current Medications
        </h3>
        <ul className="mt-2.5 space-y-2 text-xs text-[#19343A]">
          {patient.medications.map((med) => (
            <li
              key={med.name}
              className="rounded-lg border border-[#123B43]/8 bg-white p-3"
            >
              <p className="font-semibold text-[#19343A]">{med.name}</p>
              <p className="mt-0.5 text-[#6D8185]">
                {med.dosage} · {med.frequency}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-[#123B43]/10 bg-[#F5F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#19343A]">
          <Phone className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Emergency Contacts
        </h3>
        <ul className="mt-2.5 space-y-2 text-xs text-[#19343A]">
          {patient.emergencyContacts.map((contact) => (
            <li
              key={`${contact.name}-${contact.phone}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#123B43]/8 bg-white p-3"
            >
              <div>
                <p className="font-semibold text-[#19343A]">{contact.name}</p>
                <p className="text-[#6D8185]">{contact.relation}</p>
              </div>
              <span className="font-mono font-semibold text-[#087E83]">
                {contact.phone}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
