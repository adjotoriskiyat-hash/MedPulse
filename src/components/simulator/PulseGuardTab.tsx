"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { usePulseSimulator } from "@/hooks/usePulseSimulator";
import type { PatientProfile, SyncStatus, VitalReading } from "@/lib/types";
import { SimulationBanner } from "../SimulationBanner";
import { OpticalPulsePreviewCard } from "../pulseguard/OpticalPulsePreviewCard";
import { AlarmBanner, type AlarmStage } from "./AlarmBanner";
import { SimulatorControls } from "./SimulatorControls";
import { VitalMetricsStrip } from "./VitalMetricsStrip";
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

      <VitalMetricsStrip
        latestVital={latestVital}
        abnormalStreak={sim.abnormalStreak}
      />

      {/* Middle 2-Column Grid: Vital Trends (Left) + Scenario Simulator & Offline Queue (Right) */}
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#19343A]">Vital trends</h3>
              <p className="text-xs text-[#6D8185]">
                Updates every 2s · Isolated{" "}
                <span className="font-mono text-[#6D28D9]">isSimulated: true</span>
              </p>
            </div>
            <Link
              href="/doctor"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#123B43] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#19343A]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Doctor Dashboard
            </Link>
          </div>
          <VitalsChart vitals={sim.vitals} />
        </div>

        <SimulatorControls
          preset={sim.preset}
          running={sim.running}
          networkBlackout={networkBlackout}
          queuedCount={queuedCount}
          syncStatus={syncStatus}
          lastSyncNote={lastSyncNote}
          onSelectPreset={sim.selectPreset}
          onToggleRunning={sim.toggleRunning}
          onToggleBlackout={onToggleBlackout}
          onRetrySync={() => void onTriggerSync()}
        />
      </div>

      {/* Prominent Simulated Warning / Continuous Alarm Banner + Action Plan + Contacts */}
      <AlarmBanner
        stage={sim.alarmStage}
        countdownSeconds={sim.countdown}
        callCountdownSeconds={sim.callCountdown}
        triggerReason={sim.triggerReason}
        patientName={patient.name}
        latestVital={latestVital}
        escalationLog={sim.escalationLog}
        actionPlan={patient.smartActionPlan}
        emergencyContacts={patient.emergencyContacts}
        audioSuspended={sim.audioSuspended}
        onResumeAudio={() => void sim.resumeAlarmAudio()}
        onUserOkay={() => void sim.acknowledge("Patient (I'm Okay)")}
        onHelpArrived={() => void sim.acknowledge("Responder (Help Has Arrived)")}
      />

      {/* Optional collapsed-by-default optical hardware preview (isolated from alarms & sync) */}
      <OpticalPulsePreviewCard />
    </section>
  );
}
