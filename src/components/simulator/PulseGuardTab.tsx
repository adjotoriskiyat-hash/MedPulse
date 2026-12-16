"use client";

import { usePulseSimulator } from "@/hooks/usePulseSimulator";
import type { PatientProfile, SyncStatus, VitalReading } from "@/lib/types";
import { SimulationBanner } from "../SimulationBanner";
import { AlarmBanner } from "./AlarmBanner";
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
}: PulseGuardTabProps) {
  const effectiveOffline = isOffline || networkBlackout;
  const sim = usePulseSimulator(patient, effectiveOffline, onVitalEnqueued);

  return (
    <section className="space-y-4">
      <SimulationBanner sessionId={sim.sessionId} />

      <AlarmBanner
        stage={sim.alarmStage}
        countdownSeconds={sim.countdown}
        triggerReason={sim.triggerReason}
        actionPlan={patient.smartActionPlan}
        onUserOkay={() => void sim.acknowledge("Patient (I'm Okay)")}
        onHelpArrived={() => void sim.acknowledge("Responder (Help Has Arrived)")}
      />

      <SimulatorControls
        preset={sim.preset}
        running={sim.running}
        networkBlackout={networkBlackout}
        abnormalStreak={sim.abnormalStreak}
        latestVital={sim.vitals[sim.vitals.length - 1] ?? null}
        queuedCount={queuedCount}
        syncStatus={syncStatus}
        lastSyncNote={lastSyncNote}
        onSelectPreset={sim.selectPreset}
        onToggleRunning={sim.toggleRunning}
        onToggleBlackout={onToggleBlackout}
        onRetrySync={() => void onTriggerSync()}
      />

      <VitalsChart vitals={sim.vitals} />
    </section>
  );
}
