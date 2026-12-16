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
  const pulseHigh = Boolean(latestVital && latestVital.pulseBpm > 125);
  const spo2Low = Boolean(latestVital && latestVital.spo2Pct < 92);
  const bpHigh = Boolean(latestVital && latestVital.systolicBp >= 170);

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
            <HeartPulse className="h-4 w-4 text-[#087E83]" /> Heart Rate
          </span>
          <span className="rounded-full bg-[#6D28D9]/10 px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
            TEST MODE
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

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
            <Wind className="h-4 w-4 text-[#6D28D9]" /> Oxygen Saturation (SpO2)
          </span>
          <span className="rounded-full bg-[#6D28D9]/10 px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
            TEST MODE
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
          Alert threshold: &lt; 92% SpO2
        </p>
      </div>

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
            <Activity className="h-4 w-4 text-[#087E83]" /> Blood Pressure
          </span>
          <span className="rounded-full bg-[#DCEFEB] px-2 py-0.5 text-[10px] font-bold text-[#123B43]">
            Streak {Math.min(abnormalStreak, 3)}/3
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
