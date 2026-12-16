"use client";

import { HeartPulse, Phone, Pill, ShieldAlert } from "lucide-react";
import type { PatientProfile } from "@/lib/types";

interface VaultSummaryGridProps {
  patient: PatientProfile;
}

export function VaultSummaryGrid({ patient }: VaultSummaryGridProps) {
  return (
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/5 p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#DC2626]">
          <ShieldAlert className="h-4 w-4" />
          Critical Allergies
        </h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {patient.allergies.map((allergy) => (
            <span
              key={allergy}
              className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white"
            >
              {allergy}
            </span>
          ))}
        </div>
        <h4 className="mt-4 text-xs font-bold uppercase text-[#0F292E]/75">
          Chronic Conditions
        </h4>
        <p className="mt-1 text-sm font-medium text-[#0F292E]">
          {patient.chronicConditions.join(", ") || "None documented"}
        </p>
      </div>

      <div className="rounded-xl border border-[#0D5C63]/20 bg-[#F6F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0D5C63]">
          <HeartPulse className="h-4 w-4" />
          Smart Action Plan — {patient.smartActionPlan.title}
        </h3>
        <p className="mt-1.5 text-xs font-semibold text-[#0F292E]">
          Rescue: {patient.smartActionPlan.rescueMedication}
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-[#0F292E]/85">
          {patient.smartActionPlan.immediateSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="rounded-xl border border-[#0F292E]/10 bg-[#F6F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0F292E]/75">
          <Pill className="h-4 w-4 text-[#0D5C63]" />
          Current Medications
        </h3>
        <ul className="mt-2 space-y-2 text-xs text-[#0F292E]">
          {patient.medications.map((med) => (
            <li key={med.name} className="rounded-lg bg-white p-2.5">
              <p className="font-semibold">{med.name}</p>
              <p className="text-[#0F292E]/70">
                {med.dosage} · {med.frequency}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-[#0F292E]/10 bg-[#F6F8F7] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0F292E]/75">
          <Phone className="h-4 w-4 text-[#0D5C63]" />
          Emergency Contacts
        </h3>
        <ul className="mt-2 space-y-2 text-xs text-[#0F292E]">
          {patient.emergencyContacts.map((contact) => (
            <li
              key={`${contact.name}-${contact.phone}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5"
            >
              <div>
                <p className="font-semibold">{contact.name}</p>
                <p className="text-[#0F292E]/70">{contact.relation}</p>
              </div>
              <span className="font-mono font-semibold text-[#0D5C63]">
                {contact.phone}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
