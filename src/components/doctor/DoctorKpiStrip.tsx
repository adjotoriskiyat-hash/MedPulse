"use client";

import { Activity, BellRing, Wifi } from "lucide-react";

interface DoctorKpiStripProps {
  activeAlertsCount: number;
  totalAlertsCount: number;
  syncedVitalsCount: number;
  browserOffline: boolean;
  storageMode: "mongodb" | "memory" | null;
  lastRefreshed: string;
}

export function DoctorKpiStrip({
  activeAlertsCount,
  totalAlertsCount,
  syncedVitalsCount,
  browserOffline,
  storageMode,
  lastRefreshed,
}: DoctorKpiStripProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
          <BellRing className="h-4 w-4 text-[#6D28D9]" /> Active Alerts
        </p>
        <p
          className={`mt-1.5 text-2xl font-extrabold ${
            activeAlertsCount > 0 ? "text-[#6D28D9]" : "text-[#19343A]"
          }`}
        >
          {activeAlertsCount}
        </p>
        <p className="mt-0.5 text-[11px] text-[#6D8185]">
          {totalAlertsCount} total simulated alerts
        </p>
      </div>

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
          <Activity className="h-4 w-4 text-[#087E83]" /> Synced Vitals (TEST MODE)
        </p>
        <p className="mt-1.5 text-2xl font-extrabold text-[#19343A]">
          {syncedVitalsCount}
        </p>
        <p className="mt-0.5 text-[11px] text-[#6D8185]">
          Isolated from real clinical history
        </p>
      </div>

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6D8185]">
          <Wifi className="h-4 w-4 text-[#087E83]" /> Connection Mode
        </p>
        <p className="mt-1.5 text-base font-bold text-[#19343A]">
          {browserOffline
            ? "Offline (BroadcastChannel)"
            : storageMode === "memory"
              ? "In-Memory Fallback"
              : "MongoDB Atlas Live"}
        </p>
        <p className="mt-0.5 text-[11px] text-[#6D8185]">
          Updated {lastRefreshed || "just now"}
        </p>
      </div>
    </div>
  );
}
