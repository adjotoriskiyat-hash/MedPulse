"use client";

import {
  CloudOff,
  FlaskConical,
  Pause,
  Play,
  RefreshCw,
  Wifi,
} from "lucide-react";
import type { SyncStatus, VitalReading } from "@/lib/types";
import type { SimulationPreset } from "@/lib/vitals-utils";
import { VitalMetricsStrip } from "./VitalMetricsStrip";

interface SimulatorControlsProps {
  preset: SimulationPreset;
  running: boolean;
  networkBlackout: boolean;
  abnormalStreak: number;
  latestVital: VitalReading | null;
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
  abnormalStreak,
  latestVital,
  queuedCount,
  syncStatus,
  lastSyncNote,
  onSelectPreset,
  onToggleRunning,
  onToggleBlackout,
  onRetrySync,
}: SimulatorControlsProps) {
  return (
    <div className="space-y-4">
      <VitalMetricsStrip
        latestVital={latestVital}
        abnormalStreak={abnormalStreak}
      />

      {/* Separated Scenario Simulator (TEST MODE) */}
      <div className="rounded-2xl border border-[#6D28D9]/25 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#19343A]">
              <FlaskConical className="h-4 w-4 text-[#6D28D9]" />
              Scenario Simulator (TEST MODE)
            </h3>
            <p className="text-xs text-[#6D8185]">
              Select a scenario to unlock Web Audio and test 3-reading verification + 15-second grace chime.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleRunning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs font-semibold text-[#19343A] hover:bg-[#DCEFEB]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause Stream" : "Resume Stream"}
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelectPreset("NORMAL")}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              preset === "NORMAL"
                ? "bg-[#087E83] text-white shadow-xs"
                : "border border-[#123B43]/15 bg-[#F5F8F7] text-[#19343A] hover:bg-[#DCEFEB]/50"
            }`}
          >
            Normal Resting
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("ASTHMA_CRISIS")}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              preset === "ASTHMA_CRISIS"
                ? "bg-[#6D28D9] text-white shadow-xs"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9] hover:bg-[#6D28D9]/5"
            }`}
          >
            Simulate Asthma Crisis (SpO2 86%, Pulse 138 BPM)
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("BP_SPIKE")}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              preset === "BP_SPIKE"
                ? "bg-[#6D28D9] text-white shadow-xs"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9] hover:bg-[#6D28D9]/5"
            }`}
          >
            Simulate BP Spike (185/115)
          </button>
        </div>
      </div>

      {/* Separated Network Blackout & Offline Queue Status Panel */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#123B43]/10 bg-white p-4 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-[#19343A]">Offline Queue &amp; Sync:</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              syncStatus === "Synced"
                ? "bg-[#DCFCE7] text-[#15803D]"
                : syncStatus === "Needs attention"
                  ? "bg-[#DC2626]/10 text-[#DC2626]"
                  : "bg-[#FEF3C7] text-[#92400E]"
            }`}
          >
            {syncStatus}
          </span>
          <span className="text-[#6D8185]">{queuedCount} vital logs queued in Dexie</span>
          {lastSyncNote && <span className="text-[#087E83]">· {lastSyncNote}</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {queuedCount > 0 && !networkBlackout && (
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex items-center gap-1 rounded-xl border border-[#087E83]/30 bg-[#DCEFEB]/50 px-3 py-1.5 text-xs font-semibold text-[#123B43] hover:bg-[#DCEFEB]"
            >
              <RefreshCw className="h-3 w-3" /> Sync Queued Batch
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={networkBlackout}
            onClick={onToggleBlackout}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              networkBlackout
                ? "bg-[#123B43] text-white"
                : "border border-[#123B43]/20 bg-[#F5F8F7] text-[#19343A] hover:bg-[#DCEFEB]/50"
            }`}
          >
            {networkBlackout ? <CloudOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5 text-[#087E83]" />}
            Network Blackout (Offline Mode): {networkBlackout ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </div>
  );
}
