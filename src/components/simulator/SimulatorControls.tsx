"use client";

import { Activity, CloudOff, Pause, Play, RefreshCw, Wifi } from "lucide-react";
import type { SyncStatus, VitalReading } from "@/lib/types";
import type { SimulationPreset } from "@/lib/vitals-utils";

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
    <div className="space-y-4 rounded-2xl border border-[#0F292E]/10 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelectPreset("NORMAL")}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              preset === "NORMAL"
                ? "bg-[#0D5C63] text-white"
                : "border border-[#0F292E]/15 bg-[#F6F8F7] text-[#0F292E]"
            }`}
          >
            Normal Resting
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("ASTHMA_CRISIS")}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              preset === "ASTHMA_CRISIS"
                ? "bg-[#6D28D9] text-white"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9]"
            }`}
          >
            Simulate Asthma Crisis (SpO2 86%, Pulse 138 BPM)
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset("BP_SPIKE")}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              preset === "BP_SPIKE"
                ? "bg-[#6D28D9] text-white"
                : "border border-[#6D28D9]/40 bg-white text-[#6D28D9]"
            }`}
          >
            Simulate BP Spike (185/115)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleRunning}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F292E]/20 bg-[#F6F8F7] px-3 py-2 text-xs font-semibold text-[#0F292E]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause Stream" : "Resume Stream"}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={networkBlackout}
            onClick={onToggleBlackout}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
              networkBlackout
                ? "bg-[#0F292E] text-[#F6F8F7]"
                : "border border-[#0F292E]/20 bg-white text-[#0F292E]"
            }`}
          >
            {networkBlackout ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5 text-[#0D5C63]" />
            )}
            Network Blackout (Offline Mode): {networkBlackout ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="text-[11px] font-semibold uppercase text-[#0F292E]/65">Pulse</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F292E]">
            {latestVital ? `${latestVital.pulseBpm}` : "--"}{" "}
            <span className="text-xs font-medium">BPM</span>
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="text-[11px] font-semibold uppercase text-[#0F292E]/65">SpO2</p>
          <p
            className={`mt-1 text-2xl font-extrabold ${
              latestVital && latestVital.spo2Pct < 92 ? "text-[#DC2626]" : "text-[#0F292E]"
            }`}
          >
            {latestVital ? `${latestVital.spo2Pct}%` : "--"}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="text-[11px] font-semibold uppercase text-[#0F292E]/65">
            Blood Pressure
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold ${
              latestVital && latestVital.systolicBp >= 170 ? "text-[#DC2626]" : "text-[#0F292E]"
            }`}
          >
            {latestVital ? `${latestVital.systolicBp}/${latestVital.diastolicBp}` : "--"}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-[#0F292E]/65">
            <Activity className="h-3.5 w-3.5 text-[#6D28D9]" />
            Verification Streak
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#6D28D9]">
            {Math.min(abnormalStreak, 3)} / 3
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0F292E]/10 bg-[#F6F8F7] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-[#0F292E]">
            Idempotent Sync Status:
          </span>
          <span className="rounded-full bg-[#0D5C63] px-2.5 py-0.5 text-[11px] font-bold text-white">
            {syncStatus}
          </span>
          <span className="text-[#0F292E]/75">
            {queuedCount} vital logs queued offline
          </span>
          {lastSyncNote && (
            <span className="text-[#0D5C63]">· {lastSyncNote}</span>
          )}
        </div>
        {queuedCount > 0 && !networkBlackout && (
          <button
            type="button"
            onClick={onRetrySync}
            className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#0D5C63] shadow-2xs"
          >
            <RefreshCw className="h-3 w-3" /> Sync Queued Batch
          </button>
        )}
      </div>
    </div>
  );
}
