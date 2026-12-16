"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { VitalReading } from "@/lib/types";

interface VitalsChartProps {
  vitals: VitalReading[];
}

export function VitalsChart({ vitals }: VitalsChartProps) {
  const data = vitals.slice(-24).map((v) => ({
    time: new Date(v.deviceTimestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    pulseBpm: v.pulseBpm,
    spo2Pct: v.spo2Pct,
    systolicBp: v.systolicBp,
    diastolicBp: v.diastolicBp,
  }));

  if (data.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-[#123B43]/20 bg-[#F5F8F7] text-xs text-[#6D8185]">
        Waiting for simulated wearable vitals stream…
      </div>
    );
  }

  return (
    <div className="h-64 w-full rounded-xl border border-[#123B43]/10 bg-[#F5F8F7]/40 p-2.5">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#DCEFEB" />
          <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#6D8185" }} />
          <YAxis domain={[40, 210]} tick={{ fontSize: 10, fill: "#6D8185" }} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#DCEFEB",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#19343A",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line
            type="monotone"
            dataKey="pulseBpm"
            name="Pulse (BPM)"
            stroke="#087E83"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="spo2Pct"
            name="SpO2 (%)"
            stroke="#6D28D9"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="systolicBp"
            name="Systolic BP"
            stroke="#DC2626"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="diastolicBp"
            name="Diastolic BP"
            stroke="#123B43"
            strokeWidth={1.5}
            strokeDasharray="4 2"
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
