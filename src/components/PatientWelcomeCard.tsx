"use client";

import { Sparkles } from "lucide-react";

interface PatientWelcomeCardProps {
  loadingDemo: boolean;
  onLoadDemoPatient: () => void;
}

export function PatientWelcomeCard({
  loadingDemo,
  onLoadDemoPatient,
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
        Load our fictional demo patient (
        <strong className="text-[#19343A]">Adaora Okafor</strong>, O+, Penicillin &amp;
        Ibuprofen allergies, Asthma Smart Action Plan, PIN{" "}
        <strong className="text-[#19343A]">2468</strong>) in one click to explore every
        clinical and offline flow immediately.
      </p>
      <button
        type="button"
        onClick={onLoadDemoPatient}
        disabled={loadingDemo}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#087E83] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
      >
        <Sparkles className="h-4 w-4" />
        {loadingDemo ? "Loading Demo Patient…" : "Load Demo Patient"}
      </button>
    </section>
  );
}
