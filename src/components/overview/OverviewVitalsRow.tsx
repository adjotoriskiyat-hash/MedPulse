"use client";

import type { VitalReading } from "@/lib/types";

interface OverviewVitalsRowProps {
  latestVital: VitalReading | null;
}

export function OverviewVitalsRow({ latestVital }: OverviewVitalsRowProps) {
  const isSimulated = Boolean(latestVital?.isSimulated);
  const badge = (abnormal: boolean) =>
    !latestVital
      ? { label: "NO DATA", cls: "bg-[#E2E8F0] text-[#334155]" }
      : isSimulated
        ? { label: "TEST", cls: "bg-[#6D28D9] text-white" }
        : abnormal
          ? { label: "CHECK", cls: "bg-[#DC2626] text-white" }
          : { label: "NORMAL", cls: "bg-[#DCFCE7] text-[#15803D]" };

  const hrBadge = badge(
    Boolean(latestVital && (latestVital.pulseBpm > 125 || latestVital.pulseBpm < 45))
  );
  const spo2Badge = badge(Boolean(latestVital && latestVital.spo2Pct < 92));
  const bpBadge = badge(
    Boolean(latestVital && (latestVital.systolicBp >= 170 || latestVital.diastolicBp >= 105))
  );

  return (
    <div className="grid gap-3.5 sm:grid-cols-3">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            HEART RATE
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${hrBadge.cls}`}>
            {hrBadge.label}
          </span>
        </div>
        <p className="mt-2 text-2xl font-extrabold text-[#19343A]">
          {latestVital ? latestVital.pulseBpm : "--"}{" "}
          <span className="text-xs font-medium text-[#6D8185]">BPM</span>
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            SpO₂
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${spo2Badge.cls}`}>
            {spo2Badge.label}
          </span>
        </div>
        <p
          className={`mt-2 text-2xl font-extrabold ${
            latestVital && latestVital.spo2Pct < 92 ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital ? `${latestVital.spo2Pct}%` : "--"}
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            BLOOD PRESSURE
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${bpBadge.cls}`}>
            {bpBadge.label}
          </span>
        </div>
        <p className="mt-2 text-2xl font-extrabold text-[#19343A]">
          {latestVital ? `${latestVital.systolicBp}/${latestVital.diastolicBp}` : "--"}{" "}
          <span className="text-xs font-medium text-[#6D8185]">mmHg</span>
        </p>
      </div>
    </div>
  );
}
