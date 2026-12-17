"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceToStage3CallEscalation,
  createStage2EscalationLog,
  upsertPatientAlarmHistoryEntry,
} from "@/lib/alarm-escalation";
import { getSharedAlarmAudio } from "@/lib/alarm-audio";
import {
  buildEscalatedAlertRecord,
  clearPersistedAlarm,
  loadPersistedAlarm,
  savePersistedAlarm,
  type PersistedAlarmState,
} from "@/lib/alarm-storage";
import { broadcastPulseMessage } from "@/lib/broadcast";
import { getPatientLocally } from "@/lib/db";
import { createDemoPatient } from "@/lib/demo-patient";
import type { PulseAlertRecord } from "@/lib/types";
import { generateSimulatedVital } from "@/lib/vitals-utils";

export interface DoctorPreAlertState {
  countdownSeconds: number;
  reason: string;
}

/**
 * Bridges an in-flight PRE_ALERT grace countdown across route switches to /doctor
 * so escalation never stalls when the patient navigates away during the 15s countdown.
 */
export function useDoctorAlarmBridge(
  patientId: string,
  browserOffline: boolean,
  onAlertEscalated: (alert: PulseAlertRecord) => void
) {
  const [preAlert, setPreAlert] = useState<DoctorPreAlertState | null>(null);
  const escalatingRef = useRef(false);

  const escalateFromPersisted = useCallback(
    async (saved: PersistedAlarmState) => {
      if (escalatingRef.current) return;
      escalatingRef.current = true;
      try {
        const localPatient = (await getPatientLocally(patientId)) ?? createDemoPatient();
        const vital =
          saved.latestVital ??
          generateSimulatedVital(saved.preset, patientId, saved.simulationSessionId);
        const alertId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `alert-${Date.now()}`;

        const escalationLog = createStage2EscalationLog(
          localPatient.name,
          saved.reason || "3 consecutive abnormal readings",
          localPatient.emergencyContacts,
          vital
        );
        const alertRecord = buildEscalatedAlertRecord(
          alertId,
          localPatient,
          saved.reason || "3 consecutive abnormal readings",
          vital,
          saved.simulationSessionId,
          escalationLog
        );
        upsertPatientAlarmHistoryEntry(localPatient.patientId, {
          id: alertId,
          patientId: localPatient.patientId,
          triggerReason: alertRecord.triggerReason,
          createdAt: alertRecord.createdAt,
          resolvedAt: null,
          resolution: "ACTIVE",
          resolvedBy: null,
          isSimulated: true,
          escalationLog,
        });

        let synced = false;
        if (!browserOffline) {
          try {
            const res = await fetch("/api/alerts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(alertRecord),
            });
            synced = res.ok;
          } catch {
            synced = false;
          }
        }

        savePersistedAlarm({
          ...saved,
          phase: "ESCALATED",
          activeAlertId: alertId,
          callEscalationEndsAt: escalationLog.callCountdownEndsAt,
          escalationLog,
          latestVital: vital,
          savedAt: Date.now(),
          syncedToServer: synced,
        });
        getSharedAlarmAudio().start();
        setPreAlert(null);
        onAlertEscalated(alertRecord);
        broadcastPulseMessage({ type: "ALERT_ESCALATED", alert: alertRecord });
      } finally {
        escalatingRef.current = false;
      }
    },
    [browserOffline, onAlertEscalated, patientId]
  );

  const advanceStage3FromPersisted = useCallback(
    async (saved: PersistedAlarmState) => {
      if (escalatingRef.current || !saved.activeAlertId) return;
      escalatingRef.current = true;
      try {
        const localPatient =
          (await getPatientLocally(patientId)) ?? createDemoPatient();
        if (localPatient.emergencyContacts.length === 0) return;
        const vital =
          saved.latestVital ??
          generateSimulatedVital(
            saved.preset,
            patientId,
            saved.simulationSessionId
          );
        const stage3Log = advanceToStage3CallEscalation(
          saved.escalationLog,
          localPatient.emergencyContacts
        );
        const alertRecord = buildEscalatedAlertRecord(
          saved.activeAlertId,
          localPatient,
          saved.reason || "3 consecutive abnormal readings",
          vital,
          saved.simulationSessionId,
          stage3Log
        );
        let synced = saved.syncedToServer;
        if (!browserOffline) {
          try {
            const res = await fetch("/api/alerts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(alertRecord),
            });
            synced = res.ok || synced;
          } catch {
            // Keep local Stage 3 state authoritative when offline.
          }
        }
        savePersistedAlarm({
          ...saved,
          callEscalationEndsAt: null,
          escalationLog: stage3Log,
          savedAt: Date.now(),
          syncedToServer: synced,
        });
        upsertPatientAlarmHistoryEntry(localPatient.patientId, {
          id: saved.activeAlertId,
          patientId: localPatient.patientId,
          triggerReason: alertRecord.triggerReason,
          createdAt: stage3Log.doctorEscalatedAt ?? alertRecord.createdAt,
          resolvedAt: null,
          resolution: "ACTIVE",
          resolvedBy: null,
          isSimulated: true,
          escalationLog: stage3Log,
        });
        onAlertEscalated(alertRecord);
        broadcastPulseMessage({ type: "ALERT_ESCALATED", alert: alertRecord });
      } finally {
        escalatingRef.current = false;
      }
    },
    [browserOffline, onAlertEscalated, patientId]
  );

  useEffect(() => {
    const tick = () => {
      const saved = loadPersistedAlarm(patientId);
      if (!saved) {
        setPreAlert(null);
        return;
      }
      if (saved.phase === "ESCALATED") {
        setPreAlert(null);
        const callEndsAt =
          saved.callEscalationEndsAt ?? saved.escalationLog?.callCountdownEndsAt;
        if (
          callEndsAt &&
          !saved.escalationLog?.callEscalatedAt &&
          callEndsAt <= Date.now()
        ) {
          void advanceStage3FromPersisted(saved);
        }
        return;
      }
      const remainingSec = Math.ceil((saved.graceEndsAt - Date.now()) / 1000);
      if (remainingSec <= 0) {
        void escalateFromPersisted(saved);
      } else {
        setPreAlert({
          countdownSeconds: remainingSec,
          reason: saved.reason || "3 consecutive abnormal readings",
        });
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [patientId, escalateFromPersisted, advanceStage3FromPersisted]);

  const dismissPreAlert = useCallback((actor: string) => {
    getSharedAlarmAudio().stop();
    clearPersistedAlarm();
    setPreAlert(null);
    broadcastPulseMessage({
      type: "ALERT_ACKNOWLEDGED",
      alertId: "pre-alert-cancelled",
      acknowledgedBy: actor,
      acknowledgedAt: new Date().toISOString(),
    });
  }, []);

  return { preAlert, dismissPreAlert };
}
