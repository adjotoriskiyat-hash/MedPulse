"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CloudOff,
  Database,
  RefreshCw,
  Sparkles,
  Stethoscope,
  UserRound,
  Wifi,
} from "lucide-react";
import type { SyncStatus } from "@/lib/types";

interface AppHeaderProps {
  pageTitle: string;
  pageSubtitle?: string;
  workspace: "patient" | "doctor";
  isOffline: boolean;
  networkBlackout: boolean;
  queuedVitalsCount: number;
  syncStatus: SyncStatus;
  storageMode: "mongodb" | "memory" | null;
  loadingDemo?: boolean;
  onLoadDemoPatient?: () => void;
  onSyncNow?: () => void;
}

export function AppHeader({
  pageTitle,
  pageSubtitle,
  workspace,
  isOffline,
  networkBlackout,
  queuedVitalsCount,
  syncStatus,
  storageMode,
  loadingDemo = false,
  onLoadDemoPatient,
  onSyncNow,
}: AppHeaderProps) {
  const effectiveOffline = isOffline || networkBlackout;

  return (
    <header className="sticky top-0 z-20 border-b border-[#123B43]/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#123B43] text-white lg:hidden">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-[#19343A] sm:text-lg">
              {pageTitle}
            </h1>
            {pageSubtitle && (
              <p className="hidden truncate text-xs text-[#6D8185] sm:block">
                {pageSubtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              effectiveOffline
                ? "bg-[#E2E8F0] text-[#334155]"
                : "bg-[#DCFCE7] text-[#15803D]"
            }`}
          >
            {effectiveOffline ? (
              <>
                <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{networkBlackout ? "Blackout (Offline)" : "Offline"}</span>
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Online · {syncStatus}</span>
              </>
            )}
          </span>

          {storageMode === "memory" && !effectiveOffline && (
            <span
              role="status"
              title="MongoDB is unreachable; server is temporarily using volatile in-memory storage."
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#92400E]"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
              In-Memory Fallback
            </span>
          )}

          {queuedVitalsCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={effectiveOffline || syncStatus === "Syncing"}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#92400E] transition hover:bg-amber-100 disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{queuedVitalsCount} queued</span>
              {!effectiveOffline && (
                <RefreshCw
                  className={`h-3 w-3 ${syncStatus === "Syncing" ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>
          )}

          {/* Mobile Workspace Switcher shortcut */}
          <Link
            href={workspace === "patient" ? "/doctor" : "/"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#123B43]/20 bg-[#F5F8F7] px-2.5 py-1.5 text-xs font-semibold text-[#123B43] transition hover:bg-[#DCEFEB] lg:hidden"
          >
            {workspace === "patient" ? (
              <>
                <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                Doctor View
              </>
            ) : (
              <>
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                Patient View
              </>
            )}
          </Link>

          {onLoadDemoPatient && (
            <button
              type="button"
              onClick={onLoadDemoPatient}
              disabled={loadingDemo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loadingDemo ? "Loading…" : "Load Demo Patient"}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
