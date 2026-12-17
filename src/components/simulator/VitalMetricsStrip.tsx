"use client";

import { Activity, HeartPulse, Wind } from "lucide-react";
import type { VitalReading } from "@/lib/types";

interface VitalMetricsStripProps {
  latestVital: VitalReading | null;
  abnormalStreak: number;
}

export function VitalMetricsStrip({
  latestVital,
  abnormalStreak,
}: VitalMetricsStripProps) {
  const pulseHigh = Boolean(
    latestVital && (latestVital.pulseBpm > 125 || latestVital.pulseBpm < 45)
  );
  const spo2Low = Boolean(latestVital && latestVital.spo2Pct < 92);
  const bpHigh = Boolean(
    latestVital && (latestVital.systolicBp >= 170 || latestVital.diastolicBp >= 105)
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:p-4">
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase text-[#6D8185] sm:gap-1.5 sm:text-[11px]">
            <HeartPulse className="h-3.5 w-3.5 shrink-0 text-[#087E83] sm:h-4 sm:w-4" /> HEART RATE
          </span>
          <span className="rounded-full bg-[#6D28D9] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white sm:px-2 sm:text-[10px]">
            TEST
          </span>
        </div>
        <p
          className={`mt-1.5 text-2xl font-extrabold tracking-tight sm:mt-2 sm:text-3xl ${
            pulseHigh ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital ? latestVital.pulseBpm : "--"}{" "}
          <span className="text-xs font-semibold text-[#6D8185]">BPM</span>
        </p>
        <p className="mt-1 text-[11px] text-[#6D8185]">
          Alert: &gt; 125 or &lt; 45 BPM
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:p-4">
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase text-[#6D8185] sm:gap-1.5 sm:text-[11px]">
            <Wind className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] sm:h-4 sm:w-4" /> SpO₂
          </span>
          <span className="rounded-full bg-[#6D28D9] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white sm:px-2 sm:text-[10px]">
            TEST
          </span>
        </div>
        <p
          className={`mt-1.5 text-2xl font-extrabold tracking-tight sm:mt-2 sm:text-3xl ${
            spo2Low ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital ? `${latestVital.spo2Pct}%` : "--"}
        </p>
        <p className="mt-1 text-[11px] text-[#6D8185]">
          Alert: &lt; 92% SpO₂
        </p>
      </div>

      <div className="col-span-2 rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:col-span-1 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-[#6D8185] sm:text-[11px]">
            <Activity className="h-3.5 w-3.5 shrink-0 text-[#087E83] sm:h-4 sm:w-4" /> BLOOD PRESSURE
          </span>
          <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            TEST · {Math.min(abnormalStreak, 3)}/3
          </span>
        </div>
        <p
          className={`mt-1.5 text-2xl font-extrabold tracking-tight sm:mt-2 sm:text-3xl ${
            bpHigh ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital
            ? `${latestVital.systolicBp}/${latestVital.diastolicBp}`
            : "--"}{" "}
          <span className="text-xs font-semibold text-[#6D8185]">mmHg</span>
        </p>
        <p className="mt-1 text-[11px] text-[#6D8185]">
          Alert threshold: ≥ 170/105 mmHg
        </p>
      </div>
    </div>
  );
}
