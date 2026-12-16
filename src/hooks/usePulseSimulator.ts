"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PulseAlarmAudio } from "@/lib/alarm-audio";
import { broadcastPulseMessage, subscribePulseMessages } from "@/lib/broadcast";
import { enqueueVitalLocally, getRecentVitalsLocally } from "@/lib/db";
import type { PatientProfile, PulseAlertRecord, VitalReading } from "@/lib/types";
import {
  evaluateVitalAbnormality,
  generateSimulatedVital,
  type SimulationPreset,
} from "@/lib/vitals-utils";
import type { AlarmStage } from "@/components/simulator/AlarmBanner";

const GRACE_SECONDS = 15;

export function usePulseSimulator(
  patient: PatientProfile,
  effectiveOffline: boolean,
  onVitalEnqueued: (reading: VitalReading) => Promise<void>
) {
  const [sessionId] = useState(() => `sim-${Date.now().toString(36)}`);
  const [preset, setPreset] = useState<SimulationPreset>("NORMAL");
  const [running, setRunning] = useState(true);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [abnormalStreak, setAbnormalStreak] = useState(0);
  const [alarmStage, setAlarmStage] = useState<AlarmStage>("IDLE");
  const [countdown, setCountdown] = useState(GRACE_SECONDS);
  const [triggerReason, setTriggerReason] = useState("");
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);

  const alarmAudioRef = useRef<PulseAlarmAudio | null>(null);
  const alarmStageRef = useRef<AlarmStage>("IDLE");
  const activeAlertIdRef = useRef<string | null>(null);
  const latestVitalRef = useRef<VitalReading | null>(null);
  const streakRef = useRef(0);

  useEffect(() => {
    alarmStageRef.current = alarmStage;
  }, [alarmStage]);

  useEffect(() => {
    activeAlertIdRef.current = activeAlertId;
  }, [activeAlertId]);

  useEffect(() => {
    alarmAudioRef.current = new PulseAlarmAudio();
    return () => alarmAudioRef.current?.stop();
  }, []);

  useEffect(() => {
    void getRecentVitalsLocally(patient.patientId, 30).then((rows) => {
      setVitals(rows.filter((r) => r.isSimulated));
    });
  }, [patient.patientId]);

  const stopAlarmLocally = useCallback((resetPreset = false) => {
    alarmAudioRef.current?.stop();
    setAlarmStage("IDLE");
    setCountdown(GRACE_SECONDS);
    streakRef.current = 0;
    setAbnormalStreak(0);
    setActiveAlertId(null);
    if (resetPreset) {
      setPreset("NORMAL");
    }
  }, []);

  useEffect(() => {
    return subscribePulseMessages((msg) => {
      if (
        msg.type === "ALERT_ACKNOWLEDGED" &&
        (!activeAlertIdRef.current || msg.alertId === activeAlertIdRef.current)
      ) {
        stopAlarmLocally(true);
      }
    });
  }, [stopAlarmLocally]);

  // Poll /api/alerts whilst escalated so cross-device Doctor acknowledgements also stop the chime.
  useEffect(() => {
    if (alarmStage !== "ESCALATED" || !activeAlertId || effectiveOffline) return;
    let cancelled = false;

    const checkAck = async () => {
      try {
        const res = await fetch(
          `/api/alerts?simulated=true&patientId=${encodeURIComponent(patient.patientId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { alerts: PulseAlertRecord[] };
        const matched = data.alerts.find((a) => a.alertId === activeAlertId);
        if (matched && matched.status === "ACKNOWLEDGED" && !cancelled) {
          stopAlarmLocally(true);
        }
      } catch {
        // Offline or transient poll error; BroadcastChannel still handles same-browser tabs.
      }
    };

    const interval = setInterval(() => void checkAck(), 2500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [alarmStage, activeAlertId, effectiveOffline, patient.patientId, stopAlarmLocally]);

  const escalateAlert = useCallback(
    async (reason: string, vital: VitalReading) => {
      const alertId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `alert-${Date.now()}`;

      setActiveAlertId(alertId);
      setAlarmStage("ESCALATED");

      const alertRecord: PulseAlertRecord = {
        alertId,
        patientId: patient.patientId,
        patientName: patient.name,
        status: "ACTIVE",
        triggerReason: reason,
        consecutiveAbnormalCount: 3,
        latestVital: {
          pulseBpm: vital.pulseBpm,
          spo2Pct: vital.spo2Pct,
          systolicBp: vital.systolicBp,
          diastolicBp: vital.diastolicBp,
          deviceTimestamp: vital.deviceTimestamp,
        },
        smartActionPlan: patient.smartActionPlan,
        isSimulated: true,
        simulationSessionId: sessionId,
        createdAt: new Date().toISOString(),
        acknowledgedAt: null,
        acknowledgedBy: null,
      };

      broadcastPulseMessage({ type: "ALERT_ESCALATED", alert: alertRecord });

      if (!effectiveOffline) {
        await fetch("/api/alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(alertRecord),
        }).catch(() => {});
      }
    },
    [effectiveOffline, patient, sessionId]
  );

  // Chime continues throughout the 15s grace countdown AND after escalation until explicitly stopped.
  useEffect(() => {
    if (alarmStage !== "GRACE_COUNTDOWN") return;
    if (countdown <= 0) {
      if (latestVitalRef.current) {
        void escalateAlert(triggerReason, latestVitalRef.current);
      }
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [alarmStage, countdown, escalateAlert, triggerReason]);

  useEffect(() => {
    if (!running) return;
    const tick = async () => {
      const reading = generateSimulatedVital(preset, patient.patientId, sessionId);
      latestVitalRef.current = reading;
      await enqueueVitalLocally(reading);
      await onVitalEnqueued(reading);
      broadcastPulseMessage({ type: "VITAL_RECORDED", vital: reading });
      setVitals((prev) => [...prev.slice(-29), reading]);

      const check = evaluateVitalAbnormality(reading);
      if (check.isAbnormal) {
        streakRef.current += 1;
        setAbnormalStreak(streakRef.current);
        if (streakRef.current >= 3 && alarmStageRef.current === "IDLE") {
          setTriggerReason(check.reasons.join(" · "));
          setCountdown(GRACE_SECONDS);
          setAlarmStage("GRACE_COUNTDOWN");
          alarmAudioRef.current?.start();
        }
      } else if (alarmStageRef.current === "IDLE") {
        streakRef.current = 0;
        setAbnormalStreak(0);
      }
    };

    const interval = setInterval(() => void tick(), 2000);
    return () => clearInterval(interval);
  }, [running, preset, patient.patientId, sessionId, onVitalEnqueued]);

  const acknowledge = async (actor: string) => {
    const idToAck = activeAlertId;
    stopAlarmLocally(true);
    if (idToAck) {
      broadcastPulseMessage({
        type: "ALERT_ACKNOWLEDGED",
        alertId: idToAck,
        acknowledgedBy: actor,
        acknowledgedAt: new Date().toISOString(),
      });
      if (!effectiveOffline) {
        await fetch(`/api/alerts/${encodeURIComponent(idToAck)}/ack`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acknowledgedBy: actor }),
        }).catch(() => {});
      }
    }
  };

  return {
    sessionId,
    preset,
    running,
    vitals,
    abnormalStreak,
    alarmStage,
    countdown,
    triggerReason,
    selectPreset: (nextPreset: SimulationPreset) => {
      alarmAudioRef.current?.unlock();
      setPreset(nextPreset);
    },
    toggleRunning: () => {
      alarmAudioRef.current?.unlock();
      setRunning((r) => !r);
    },
    acknowledge,
  };
}
