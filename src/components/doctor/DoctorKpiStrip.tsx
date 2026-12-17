"use client";

import { Activity, BellRing, Database, Wifi } from "lucide-react";

interface DoctorKpiStripProps {
  activeAlertsCount: number;
  totalAlertsCount: number;
  syncedVitalsCount: number;
  browserOffline: boolean;
  usingLocalCache?: boolean;
  storageMode: "mongodb" | "memory" | null;
  lastRefreshed: string;
}

export function DoctorKpiStrip({
  activeAlertsCount,
  totalAlertsCount,
  syncedVitalsCount,
  browserOffline,
  usingLocalCache = false,
  storageMode,
  lastRefreshed,
}: DoctorKpiStripProps) {
  const isOfflineMode = browserOffline || usingLocalCache;
  const connectionLabel = isOfflineMode
    ? "Offline · Local Dexie Cache"
    : storageMode === "memory"
      ? "In-Memory Fallback"
      : "MongoDB Atlas Live";

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6D8185] sm:text-xs">
          <BellRing className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] sm:h-4 sm:w-4" />
          Active Alerts
        </p>
        <p
          className={`mt-1 text-xl font-extrabold sm:mt-1.5 sm:text-2xl ${
            activeAlertsCount > 0 ? "text-[#6D28D9]" : "text-[#19343A]"
          }`}
        >
          {activeAlertsCount}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-[#6D8185]">
          {totalAlertsCount} total simulated
        </p>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6D8185] sm:text-xs">
          <Activity className="h-3.5 w-3.5 shrink-0 text-[#087E83] sm:h-4 sm:w-4" />
          {isOfflineMode ? "Cached Vitals" : "Synced Vitals"}
        </p>
        <p className="mt-1 text-xl font-extrabold text-[#19343A] sm:mt-1.5 sm:text-2xl">
          {syncedVitalsCount}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-[#6D8185]">
          {isOfflineMode ? "From Dexie on-device" : "Isolated TEST history"}
        </p>
      </div>

      <div className="col-span-2 rounded-xl border border-[#DCE6E4] bg-white p-3 shadow-xs sm:col-span-1 sm:p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6D8185] sm:text-xs">
          {isOfflineMode ? (
            <Database className="h-3.5 w-3.5 shrink-0 text-[#087E83] sm:h-4 sm:w-4" />
          ) : (
            <Wifi className="h-3.5 w-3.5 shrink-0 text-[#087E83] sm:h-4 sm:w-4" />
          )}
          Connection Status
        </p>
        <p className="mt-1 text-sm font-bold text-[#19343A] sm:mt-1.5 sm:text-base">
          {connectionLabel}
        </p>
        <p className="mt-0.5 text-[11px] text-[#6D8185]">
          Updated {lastRefreshed || "just now"}
        </p>
      </div>
    </div>
  );
}
