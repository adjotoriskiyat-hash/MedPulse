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
    <div className="grid gap-3.5 sm:grid-cols-3">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            <HeartPulse className="h-4 w-4 text-[#087E83]" /> HEART RATE
          </span>
          <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            TEST
          </span>
        </div>
        <p
          className={`mt-2 text-3xl font-extrabold tracking-tight ${
            pulseHigh ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital ? latestVital.pulseBpm : "--"}{" "}
          <span className="text-xs font-semibold text-[#6D8185]">BPM</span>
        </p>
        <p className="mt-1 text-[11px] text-[#6D8185]">
          Alert threshold: &gt; 125 or &lt; 45 BPM
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            <Wind className="h-4 w-4 text-[#6D28D9]" /> SpO₂
          </span>
          <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            TEST
          </span>
        </div>
        <p
          className={`mt-2 text-3xl font-extrabold tracking-tight ${
            spo2Low ? "text-[#DC2626]" : "text-[#19343A]"
          }`}
        >
          {latestVital ? `${latestVital.spo2Pct}%` : "--"}
        </p>
        <p className="mt-1 text-[11px] text-[#6D8185]">
          Alert threshold: &lt; 92% SpO₂
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6D8185]">
            <Activity className="h-4 w-4 text-[#087E83]" /> BLOOD PRESSURE
          </span>
          <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            TEST · {Math.min(abnormalStreak, 3)}/3
          </span>
        </div>
        <p
          className={`mt-2 text-3xl font-extrabold tracking-tight ${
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
