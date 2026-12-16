"use client";

import {
  CloudOff,
  FlaskConical,
  Pause,
  Play,
  RefreshCw,
  Wifi,
} from "lucide-react";
import type { SyncStatus } from "@/lib/types";
import type { SimulationPreset } from "@/lib/vitals-utils";

interface SimulatorControlsProps {
  preset: SimulationPreset;
  running: boolean;
  networkBlackout: boolean;
  queuedCount: number;
  syncStatus: SyncStatus;
  lastSyncNote: string | null;
  onSelectPreset: (preset: SimulationPreset) => void;
  onToggleRunning: () => void;
  onToggleBlackout: () => void;
  onRetrySync: () => void;
}

export function SimulatorControls({
  preset,
  running,
  networkBlackout,
  queuedCount,
  syncStatus,
  lastSyncNote,
  onSelectPreset,
  onToggleRunning,
  onToggleBlackout,
  onRetrySync,
}: SimulatorControlsProps) {
  return (
    <div className="flex flex-col justify-between space-y-4">
      {/* Scenario Simulator */}
      <div className="rounded-xl border border-[#6D28D9]/30 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
              <FlaskConical className="h-4 w-4 text-[#6D28D9]" />
              Scenario Simulator
            </h3>
            <p className="mt-0.5 text-xs text-[#6D8185]">
              Triggers 3-reading verification &amp; 15s grace chime
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleRunning}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE6E4] bg-[#F5F8F7] px-3 py-1.5 text-xs font-semibold text-[#19343A] transition hover:bg-[#DCEFEB]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Resume"}
          </button>
        </div>

        <div className="mt-3.5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onSelectPreset("NORMAL")}
            className={`w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
              preset === "NORMAL"
                ? "bg-[#087E83] text-white shadow-xs hover:bg-[#06686C]"
                : "border border-[#DCE6E4] bg-[#F5F8F7] text-[#19343A] hover:bg-[#DCEFEB]"
            }`}
          >
            Normal readings (SpO₂ 98%, Pulse 72 BPM)
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("ASTHMA_CRISIS")}
            className={`w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
              preset === "ASTHMA_CRISIS"
                ? "bg-[#6D28D9] text-white shadow-xs hover:bg-[#5B21B6]"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9] hover:bg-[#6D28D9]/5"
            }`}
          >
            Low oxygen + elevated pulse (Asthma Crisis · SpO₂ 86%, 138 BPM)
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("BP_SPIKE")}
            className={`w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
              preset === "BP_SPIKE"
                ? "bg-[#6D28D9] text-white shadow-xs hover:bg-[#5B21B6]"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9] hover:bg-[#6D28D9]/5"
            }`}
          >
            Hypertensive spike (BP 185/115 mmHg)
          </button>
        </div>
      </div>

      {/* Network Blackout & Offline Queue Panel */}
      <div className="space-y-3 rounded-xl border border-[#DCE6E4] bg-white p-4 text-xs shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-[#19343A]">Offline Sync Queue</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              syncStatus === "Synced"
                ? "bg-[#DCFCE7] text-[#15803D]"
                : syncStatus === "Needs attention"
                  ? "bg-[#DC2626] text-white"
                  : "bg-[#FEF3C7] text-[#92400E]"
            }`}
          >
            {syncStatus}
          </span>
        </div>

        <p className="text-[#6D8185]">
          <strong className="text-[#19343A]">{queuedCount}</strong> vital logs queued in
          IndexedDB (Dexie)
          {lastSyncNote ? ` · ${lastSyncNote}` : ""}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={networkBlackout}
            onClick={onToggleBlackout}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              networkBlackout
                ? "bg-[#123B43] text-white hover:bg-[#19343A]"
                : "border border-[#DCE6E4] bg-[#F5F8F7] text-[#19343A] hover:bg-[#DCEFEB]"
            }`}
          >
            {networkBlackout ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5 text-[#087E83]" />
            )}
            Network Blackout: {networkBlackout ? "ON" : "OFF"}
          </button>

          {queuedCount > 0 && !networkBlackout && (
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex items-center gap-1 rounded-xl bg-[#087E83] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#06686C]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
