"use client";

import { Sparkles, UserPlus } from "lucide-react";
import { DEMO_PATIENT_ID, DEMO_PATIENT_PRESETS } from "@/lib/demo-patient";

interface PatientWelcomeCardProps {
  loadingDemo: boolean;
  onSelectDemoPreset: (presetId: string) => void;
  onOpenCustomModal: () => void;
}

export function PatientWelcomeCard({
  loadingDemo,
  onSelectDemoPreset,
  onOpenCustomModal,
}: PatientWelcomeCardProps) {
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-[#123B43]/10 bg-white p-7 text-center shadow-xs sm:p-10">
      <span className="inline-flex rounded-full bg-[#DCEFEB] px-3 py-1 text-xs font-semibold text-[#123B43]">
        Offline-First Personal Clinical Vault
      </span>
      <h2 className="mt-4 text-2xl font-bold tracking-tight text-[#19343A]">
        Carry Life-Saving Medical Records Anywhere
      </h2>
      <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[#6D8185]">
        Load a fictional demo patient profile in one click (PIN{" "}
        <strong className="text-[#19343A]">2468</strong>) or create a custom test
        profile to inspect condition-aware drug screening, offline vault sync, and QR
        Clinic Pass flows.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => onSelectDemoPreset(DEMO_PATIENT_ID)}
          disabled={loadingDemo}
          className="inline-flex items-center gap-2 rounded-xl bg-[#087E83] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {loadingDemo ? "Loading Demo Patient…" : "Load Demo Patient"}
        </button>
        <button
          type="button"
          onClick={onOpenCustomModal}
          disabled={loadingDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-5 py-3 text-sm font-semibold text-[#123B43] transition hover:border-[#087E83] hover:bg-[#DCEFEB] disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4 text-[#087E83]" aria-hidden="true" />
          Create Custom Patient
        </button>
      </div>

      <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-3">
        {DEMO_PATIENT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            disabled={loadingDemo}
            onClick={() => onSelectDemoPreset(preset.id)}
            className="rounded-xl border border-[#DCE6E4] bg-[#F5F8F7] p-3 text-left transition hover:border-[#087E83] hover:bg-[#DCEFEB]/50 disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-[#19343A]">{preset.name}</span>
              <span className="rounded-full bg-[#DC2626]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                {preset.bloodGroup}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#6D8185]">
              {preset.summary}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}
