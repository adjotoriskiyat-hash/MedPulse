"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { usePulseSimulator } from "@/hooks/usePulseSimulator";
import type { PatientProfile, SyncStatus, VitalReading } from "@/lib/types";
import { SimulationBanner } from "../SimulationBanner";
import { AlarmBanner, type AlarmStage } from "./AlarmBanner";
import { SimulatorControls } from "./SimulatorControls";
import { VitalsChart } from "./VitalsChart";

interface PulseGuardTabProps {
  patient: PatientProfile;
  isOffline: boolean;
  networkBlackout: boolean;
  queuedCount: number;
  syncStatus: SyncStatus;
  lastSyncNote: string | null;
  onToggleBlackout: () => void;
  onVitalEnqueued: (reading: VitalReading) => Promise<void>;
  onTriggerSync: () => Promise<void>;
  onSnapshotChange?: (latestVital: VitalReading | null, stage: AlarmStage) => void;
}

export function PulseGuardTab({
  patient,
  isOffline,
  networkBlackout,
  queuedCount,
  syncStatus,
  lastSyncNote,
  onToggleBlackout,
  onVitalEnqueued,
  onTriggerSync,
  onSnapshotChange,
}: PulseGuardTabProps) {
  const effectiveOffline = isOffline || networkBlackout;
  const sim = usePulseSimulator(patient, effectiveOffline, onVitalEnqueued);
  const latestVital = sim.vitals[sim.vitals.length - 1] ?? null;

  useEffect(() => {
    onSnapshotChange?.(latestVital, sim.alarmStage);
  }, [latestVital, sim.alarmStage, onSnapshotChange]);

  return (
    <section className="space-y-5">
      <SimulationBanner sessionId={sim.sessionId} />

      <AlarmBanner
        stage={sim.alarmStage}
        countdownSeconds={sim.countdown}
        triggerReason={sim.triggerReason}
        actionPlan={patient.smartActionPlan}
        emergencyContacts={patient.emergencyContacts}
        onUserOkay={() => void sim.acknowledge("Patient (I'm Okay)")}
        onHelpArrived={() => void sim.acknowledge("Responder (Help Has Arrived)")}
      />

      <SimulatorControls
        preset={sim.preset}
        running={sim.running}
        networkBlackout={networkBlackout}
        abnormalStreak={sim.abnormalStreak}
        latestVital={latestVital}
        queuedCount={queuedCount}
        syncStatus={syncStatus}
        lastSyncNote={lastSyncNote}
        onSelectPreset={sim.selectPreset}
        onToggleRunning={sim.toggleRunning}
        onToggleBlackout={onToggleBlackout}
        onRetrySync={() => void onTriggerSync()}
      />

      <div className="rounded-2xl border border-[#123B43]/10 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#19343A]">Live Telemetry Trend</h3>
            <p className="text-xs text-[#6D8185]">
              Updates every 2 seconds · Tagged <span className="font-mono text-[#6D28D9]">isSimulated: true</span>
            </p>
          </div>
          <Link
            href="/doctor"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-1.5 text-xs font-semibold text-[#123B43] hover:bg-[#DCEFEB]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#087E83]" />
            Open Doctor Dashboard (New Tab)
          </Link>
        </div>
        <VitalsChart vitals={sim.vitals} />
      </div>
    </section>
  );
}
