"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CloudOff,
  Database,
  RefreshCw,
  Sparkles,
  Wifi,
} from "lucide-react";
import type { SyncStatus } from "@/lib/types";

interface AppHeaderProps {
  isOffline: boolean;
  networkBlackout: boolean;
  queuedVitalsCount: number;
  syncStatus: SyncStatus;
  storageMode: "mongodb" | "memory" | null;
  loadingDemo: boolean;
  onLoadDemoPatient: () => void;
  onSyncNow: () => void;
}

export function AppHeader({
  isOffline,
  networkBlackout,
  queuedVitalsCount,
  syncStatus,
  storageMode,
  loadingDemo,
  onLoadDemoPatient,
  onSyncNow,
}: AppHeaderProps) {
  const effectiveOffline = isOffline || networkBlackout;

  return (
    <header className="sticky top-0 z-30 border-b border-[#0F292E]/10 bg-[#F6F8F7]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D5C63] text-[#F6F8F7] shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#0F292E]">
              PulsePass
            </h1>
            <p className="text-xs text-[#0F292E]/70">
              MedPass Vault &amp; PulseGuard
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              effectiveOffline
                ? "bg-[#0F292E] text-[#F6F8F7]"
                : "bg-[#0D5C63]/10 text-[#0D5C63]"
            }`}
          >
            {effectiveOffline ? (
              <>
                <CloudOff className="h-3.5 w-3.5" />
                {networkBlackout ? "Network Blackout (Offline)" : "Offline Mode"}
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" />
                Online Ready
              </>
            )}
          </span>

          {storageMode === "memory" && !effectiveOffline && (
            <span
              role="status"
              title="MongoDB is unreachable; server is temporarily using volatile in-memory storage."
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              In-Memory Fallback
            </span>
          )}

          {queuedVitalsCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={effectiveOffline || syncStatus === "Syncing"}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0D5C63]/30 bg-white px-3 py-1 text-xs font-semibold text-[#0F292E] shadow-xs transition hover:bg-[#0D5C63]/5 disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5 text-[#0D5C63]" />
              <span>{queuedVitalsCount} vital logs queued offline</span>
              <span className="rounded bg-[#0D5C63]/10 px-1.5 py-0.5 text-[10px] text-[#0D5C63]">
                {syncStatus}
              </span>
              {!effectiveOffline && (
                <RefreshCw
                  className={`h-3 w-3 text-[#0D5C63] ${
                    syncStatus === "Syncing" ? "animate-spin" : ""
                  }`}
                />
              )}
            </button>
          )}

          <Link
            href="/doctor"
            className="rounded-lg border border-[#0F292E]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F292E] transition hover:border-[#0D5C63] hover:text-[#0D5C63]"
          >
            Doctor View
          </Link>

          <button
            type="button"
            onClick={onLoadDemoPatient}
            disabled={loadingDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0a4b51] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {loadingDemo ? "Loading…" : "Load Demo Patient"}
          </button>
        </div>
      </div>
    </header>
  );
}
