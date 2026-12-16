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
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-[#0F292E]/20 bg-[#F6F8F7] text-xs text-[#0F292E]/65">
        Waiting for simulated wearable vitals stream…
      </div>
    );
  }

  return (
    <div className="h-64 w-full rounded-xl border border-[#0F292E]/10 bg-white p-3">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#0F292E" }} />
          <YAxis domain={[40, 210]} tick={{ fontSize: 10, fill: "#0F292E" }} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#CBD5E1",
              borderRadius: "10px",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line
            type="monotone"
            dataKey="pulseBpm"
            name="Pulse (BPM)"
            stroke="#0D5C63"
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
            stroke="#0F292E"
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
