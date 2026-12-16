"use client";

import { Droplets, HeartPulse, Phone, Pill, ShieldAlert, Stethoscope } from "lucide-react";
import type { PatientProfile } from "@/lib/types";

interface VaultSummaryGridProps {
  patient: PatientProfile;
}

export function VaultSummaryGrid({ patient }: VaultSummaryGridProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          <Droplets className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
          Blood Group
        </h3>
        <div className="mt-2.5 flex items-baseline gap-3">
          <span className="text-3xl font-extrabold text-[#DC2626]">
            {patient.bloodGroup}
          </span>
          <span className="text-xs text-[#6D8185]">
            Visible immediately on Stage 1 Emergency Strip
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-[#DC2626]/30 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#DC2626]">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          Known Allergies
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {patient.allergies.length > 0 ? (
            patient.allergies.map((allergy) => (
              <span
                key={allergy}
                className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-bold text-white"
              >
                {allergy}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#6D8185]">No known allergies documented</span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          <Stethoscope className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Medical Conditions
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {patient.chronicConditions.length > 0 ? (
            patient.chronicConditions.map((cond) => (
              <span
                key={cond}
                className="rounded-lg bg-[#DCEFEB] px-3 py-1 text-xs font-semibold text-[#123B43]"
              >
                {cond}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#6D8185]">None documented</span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          <Pill className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Current Medications
        </h3>
        <ul className="mt-2.5 space-y-2 text-xs text-[#19343A]">
          {patient.medications.map((med) => (
            <li
              key={med.name}
              className="rounded-lg border border-[#DCE6E4] bg-[#F5F8F7] p-3"
            >
              <p className="font-semibold text-[#19343A]">{med.name}</p>
              <p className="mt-0.5 text-[#6D8185]">
                {med.dosage} · {med.frequency}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087E83]">
          <HeartPulse className="h-4 w-4" aria-hidden="true" />
          Emergency Instructions (Smart Action Plan)
        </h3>
        <p className="mt-2 rounded-lg bg-[#DCEFEB] px-3 py-1.5 text-xs font-semibold text-[#123B43]">
          Rescue: {patient.smartActionPlan.rescueMedication}
        </p>
        <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#19343A]">
          {patient.smartActionPlan.immediateSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {patient.smartActionPlan.callEmergencyNote && (
          <p className="mt-2 text-xs font-semibold text-[#DC2626]">
            {patient.smartActionPlan.callEmergencyNote}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          <Phone className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Emergency Contacts
        </h3>
        <ul className="mt-2.5 space-y-2 text-xs text-[#19343A]">
          {patient.emergencyContacts.map((contact) => (
            <li
              key={`${contact.name}-${contact.phone}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DCE6E4] bg-[#F5F8F7] p-3"
            >
              <div>
                <p className="font-semibold text-[#19343A]">{contact.name}</p>
                <p className="text-[#6D8185]">{contact.relation}</p>
              </div>
              <a
                href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}
                className="font-mono font-semibold text-[#087E83] hover:underline"
              >
                {contact.phone}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
