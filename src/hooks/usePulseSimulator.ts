"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSharedAlarmAudio, type PulseAlarmAudio } from "@/lib/alarm-audio";
import {
  advanceToStage3CallEscalation,
  createStage2EscalationLog,
  resolveActorToStatus,
  resolvePatientAlarmHistoryEntry,
  STAGE_1_GRACE_SECONDS,
  STAGE_3_CALL_COUNTDOWN_SECONDS,
  upsertPatientAlarmHistoryEntry,
} from "@/lib/alarm-escalation";
import {
  buildEscalatedAlertRecord,
  clearPersistedAlarm,
  loadPersistedAlarm,
  savePersistedAlarm,
  shouldClearStaleLocalAlarm,
} from "@/lib/alarm-storage";
import { broadcastPulseMessage, subscribePulseMessages } from "@/lib/broadcast";
import { enqueueVitalLocally, getRecentVitalsLocally } from "@/lib/db";
import type {
  AlarmEscalationLog,
  PatientProfile,
  PulseAlertRecord,
  VitalReading,
} from "@/lib/types";
import {
  evaluateVitalAbnormality,
  generateSimulatedVital,
  type SimulationPreset,
} from "@/lib/vitals-utils";
import type { AlarmStage } from "@/components/simulator/AlarmBanner";

function inferPresetFromReason(reason: string): SimulationPreset {
  return /bp|hypertensive|170|185/i.test(reason) ? "BP_SPIKE" : "ASTHMA_CRISIS";
}

export function usePulseSimulator(
  patient: PatientProfile,
  effectiveOffline: boolean,
  onVitalEnqueued: (reading: VitalReading) => Promise<void>
) {
  const [sessionId, setSessionId] = useState(() => `sim-${Date.now().toString(36)}`);
  const [preset, setPreset] = useState<SimulationPreset>("NORMAL");
  const [running, setRunning] = useState(true);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [abnormalStreak, setAbnormalStreak] = useState(0);
  const [alarmStage, setAlarmStage] = useState<AlarmStage>("IDLE");
  const [countdown, setCountdown] = useState(STAGE_1_GRACE_SECONDS);
  const [callCountdown, setCallCountdown] = useState(STAGE_3_CALL_COUNTDOWN_SECONDS);
  const [escalationLog, setEscalationLog] = useState<AlarmEscalationLog | null>(null);
  const [triggerReason, setTriggerReason] = useState("");
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
  const [audioSuspended, setAudioSuspended] = useState(false);

  const alarmAudioRef = useRef<PulseAlarmAudio | null>(null);
  const alarmStageRef = useRef<AlarmStage>("IDLE");
  const activeAlertIdRef = useRef<string | null>(null);
  const latestVitalRef = useRef<VitalReading | null>(null);
  const presetRef = useRef<SimulationPreset>("NORMAL");
  const sessionIdRef = useRef(sessionId);
  const patientRef = useRef(patient);
  const graceEndsAtRef = useRef<number>(0);
  const callCountdownEndsAtRef = useRef<number>(0);
  const escalationLogRef = useRef<AlarmEscalationLog | null>(null);
  const triggerReasonRef = useRef<string>("");
  const streakRef = useRef(0);

  useEffect(() => {
    patientRef.current = patient;
  }, [patient]);

  useEffect(() => {
    alarmStageRef.current = alarmStage;
  }, [alarmStage]);

  useEffect(() => {
    activeAlertIdRef.current = activeAlertId;
  }, [activeAlertId]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    escalationLogRef.current = escalationLog;
  }, [escalationLog]);

  useEffect(() => {
    triggerReasonRef.current = triggerReason;
  }, [triggerReason]);

  const ensureAlarmAudio = useCallback(() => {
    const audio = alarmAudioRef.current ?? getSharedAlarmAudio();
    alarmAudioRef.current = audio;
    audio.start();
    setAudioSuspended(audio.isSuspended());
  }, []);

  const resumeAlarmAudio = useCallback(async () => {
    const audio = alarmAudioRef.current ?? getSharedAlarmAudio();
    alarmAudioRef.current = audio;
    const resumed = await audio.resumeAudio();
    setAudioSuspended(!resumed && audio.isSuspended());
  }, []);

  const stopAlarmLocally = useCallback((resetPreset = false) => {
    const audio = alarmAudioRef.current ?? getSharedAlarmAudio();
    audio.stop();
    clearPersistedAlarm();
    setAudioSuspended(false);
    setAlarmStage("IDLE");
    alarmStageRef.current = "IDLE";
    setCountdown(STAGE_1_GRACE_SECONDS);
    setCallCountdown(STAGE_3_CALL_COUNTDOWN_SECONDS);
    setEscalationLog(null);
    escalationLogRef.current = null;
    graceEndsAtRef.current = 0;
    callCountdownEndsAtRef.current = 0;
    streakRef.current = 0;
    setAbnormalStreak(0);
    setActiveAlertId(null);
    activeAlertIdRef.current = null;
    if (resetPreset) {
      setPreset("NORMAL");
      presetRef.current = "NORMAL";
    }
  }, []);

  const triggerStage3CallEscalation = useCallback(
    async (
      alertId: string,
      reason: string,
      vital: VitalReading,
      currentLog: AlarmEscalationLog | null
    ) => {
      const currentPatient = patientRef.current;
      if (currentPatient.emergencyContacts.length === 0) {
        callCountdownEndsAtRef.current = 0;
        setCallCountdown(0);
        return;
      }
      const nextLog = advanceToStage3CallEscalation(
        currentLog ?? undefined,
        currentPatient.emergencyContacts
      );
      setEscalationLog(nextLog);
      escalationLogRef.current = nextLog;
      callCountdownEndsAtRef.current = 0;
      setCallCountdown(0);
      setAlarmStage("CALL_ESCALATED");
      alarmStageRef.current = "CALL_ESCALATED";
      ensureAlarmAudio();

      const effectivePreset =
        presetRef.current !== "NORMAL"
          ? presetRef.current
          : inferPresetFromReason(reason);
      const savedBase = {
        patientId: currentPatient.patientId,
        phase: "ESCALATED" as const,
        preset: effectivePreset,
        reason,
        graceEndsAt: graceEndsAtRef.current || Date.now(),
        callEscalationEndsAt: null,
        activeAlertId: alertId,
        simulationSessionId: sessionIdRef.current,
        latestVital: vital,
        savedAt: Date.now(),
        syncedToServer: false,
        escalationLog: nextLog,
      };
      savePersistedAlarm(savedBase);

      const alertRecord: PulseAlertRecord = buildEscalatedAlertRecord(
        alertId,
        currentPatient,
        reason,
        vital,
        sessionIdRef.current,
        nextLog
      );

      upsertPatientAlarmHistoryEntry(currentPatient.patientId, {
        id: alertId,
        patientId: currentPatient.patientId,
        triggerReason: reason,
        createdAt: nextLog.doctorEscalatedAt ?? alertRecord.createdAt,
        resolvedAt: null,
        resolution: "ACTIVE",
        resolvedBy: null,
        isSimulated: true,
        escalationLog: nextLog,
      });

      broadcastPulseMessage({ type: "ALERT_ESCALATED", alert: alertRecord });

      if (!effectiveOffline) {
        try {
          const res = await fetch("/api/alerts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(alertRecord),
          });
          if (res.ok && activeAlertIdRef.current === alertId) {
            savePersistedAlarm({ ...savedBase, syncedToServer: true });
          }
        } catch {
          // Offline or transient network error; local state remains authoritative.
        }
      }
    },
    [effectiveOffline, ensureAlarmAudio]
  );

  const escalateAlert = useCallback(
    async (
      reason: string,
      vital: VitalReading,
      overridePreset?: SimulationPreset,
      overrideSessionId?: string
    ) => {
      const alertId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `alert-${Date.now()}`;
      const effectiveSession = overrideSessionId ?? sessionIdRef.current;
      const effectivePreset =
        overridePreset && overridePreset !== "NORMAL"
          ? overridePreset
          : presetRef.current !== "NORMAL"
            ? presetRef.current
            : inferPresetFromReason(reason);

      const stage2Log = createStage2EscalationLog(
        patient.name,
        reason,
        patient.emergencyContacts,
        vital
      );
      const callEndsAt = stage2Log.callCountdownEndsAt ?? 0;

      setActiveAlertId(alertId);
      activeAlertIdRef.current = alertId;
      setEscalationLog(stage2Log);
      escalationLogRef.current = stage2Log;
      callCountdownEndsAtRef.current = callEndsAt;
      setCallCountdown(callEndsAt > 0 ? STAGE_3_CALL_COUNTDOWN_SECONDS : 0);
      setAlarmStage("ESCALATED");
      alarmStageRef.current = "ESCALATED";
      setTriggerReason(reason);
      triggerReasonRef.current = reason;
      setPreset(effectivePreset);
      presetRef.current = effectivePreset;
      ensureAlarmAudio();

      const savedBase = {
        patientId: patient.patientId,
        phase: "ESCALATED" as const,
        preset: effectivePreset,
        reason,
        graceEndsAt: graceEndsAtRef.current || Date.now(),
        callEscalationEndsAt: callEndsAt,
        activeAlertId: alertId,
        simulationSessionId: effectiveSession,
        latestVital: vital,
        savedAt: Date.now(),
        syncedToServer: false,
        escalationLog: stage2Log,
      };
      savePersistedAlarm(savedBase);

      const alertRecord: PulseAlertRecord = buildEscalatedAlertRecord(
        alertId,
        patient,
        reason,
        vital,
        effectiveSession,
        stage2Log
      );

      upsertPatientAlarmHistoryEntry(patient.patientId, {
        id: alertId,
        patientId: patient.patientId,
        triggerReason: reason,
        createdAt: stage2Log.doctorEscalatedAt ?? alertRecord.createdAt,
        resolvedAt: null,
        resolution: "ACTIVE",
        resolvedBy: null,
        isSimulated: true,
        escalationLog: stage2Log,
      });

      broadcastPulseMessage({ type: "ALERT_ESCALATED", alert: alertRecord });

      if (!effectiveOffline) {
        try {
          const res = await fetch("/api/alerts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(alertRecord),
          });
          if (res.ok && activeAlertIdRef.current === alertId) {
            savePersistedAlarm({ ...savedBase, syncedToServer: true });
          }
        } catch {
          // Will replay idempotently on reconnect via hydration effect.
        }
      }
    },
    [effectiveOffline, ensureAlarmAudio, patient]
  );

  useEffect(() => {
    alarmAudioRef.current = getSharedAlarmAudio();
    return () => {
      if (alarmStageRef.current === "IDLE") {
        alarmAudioRef.current?.stop();
      }
    };
  }, []);

  useEffect(() => {
    void getRecentVitalsLocally(patient.patientId, 30).then((rows) => {
      const simRows = rows.filter((r) => r.isSimulated);
      setVitals(simRows);
      if (!latestVitalRef.current && simRows.length > 0) {
        latestVitalRef.current = simRows[simRows.length - 1];
      }
    });
  }, [patient.patientId]);

  useEffect(() => {
    let cancelled = false;
    const saved = loadPersistedAlarm(patient.patientId);

    if (!saved && alarmStageRef.current !== "IDLE") {
      // Clear any prior profile's in-flight alarm state and timers immediately on patient switch.
      stopAlarmLocally(true);
    }

    if (saved) {
      setSessionId(saved.simulationSessionId);
      sessionIdRef.current = saved.simulationSessionId;
      setPreset(saved.preset);
      presetRef.current = saved.preset;
      setTriggerReason(saved.reason);
      triggerReasonRef.current = saved.reason;
      streakRef.current = 3;
      setAbnormalStreak(3);
      graceEndsAtRef.current = saved.graceEndsAt;
      if (saved.latestVital) {
        latestVitalRef.current = saved.latestVital;
      }

      if (saved.phase === "ESCALATED") {
        setActiveAlertId(saved.activeAlertId);
        activeAlertIdRef.current = saved.activeAlertId;
        const savedLog = saved.escalationLog ?? null;
        setEscalationLog(savedLog);
        escalationLogRef.current = savedLog;

        if (savedLog?.callEscalatedAt) {
          setAlarmStage("CALL_ESCALATED");
          alarmStageRef.current = "CALL_ESCALATED";
          setCallCountdown(0);
          ensureAlarmAudio();
        } else {
          const callEndsAt =
            saved.callEscalationEndsAt ?? savedLog?.callCountdownEndsAt ?? null;
          callCountdownEndsAtRef.current = callEndsAt ?? 0;
          if (callEndsAt == null) {
            setCallCountdown(0);
            setAlarmStage("ESCALATED");
            alarmStageRef.current = "ESCALATED";
            ensureAlarmAudio();
          } else {
            const remainingCall = Math.ceil((callEndsAt - Date.now()) / 1000);
            if (remainingCall <= 0 && saved.activeAlertId) {
              const fallbackVital =
                saved.latestVital ??
                generateSimulatedVital(
                  saved.preset,
                  patient.patientId,
                  saved.simulationSessionId
                );
              void triggerStage3CallEscalation(
                saved.activeAlertId,
                saved.reason || "3 consecutive abnormal readings",
                fallbackVital,
                savedLog
              );
            } else {
              setCallCountdown(Math.max(1, remainingCall));
              setAlarmStage("ESCALATED");
              alarmStageRef.current = "ESCALATED";
              ensureAlarmAudio();
            }
          }
        }
      } else {
        const remainingSec = Math.ceil((saved.graceEndsAt - Date.now()) / 1000);
        if (remainingSec > 0) {
          setCountdown(remainingSec);
          setAlarmStage("GRACE_COUNTDOWN");
          alarmStageRef.current = "GRACE_COUNTDOWN";
          ensureAlarmAudio();
        } else {
          const fallbackVital =
            saved.latestVital ??
            generateSimulatedVital(
              saved.preset,
              patient.patientId,
              saved.simulationSessionId
            );
          void escalateAlert(
            saved.reason || "3 consecutive abnormal readings",
            fallbackVital,
            saved.preset,
            saved.simulationSessionId
          );
        }
      }
    }

    if (!effectiveOffline) {
      void (async () => {
        try {
          if (saved?.phase === "ESCALATED" && !saved.syncedToServer && saved.activeAlertId) {
            const vital =
              saved.latestVital ??
              generateSimulatedVital(
                saved.preset,
                patient.patientId,
                saved.simulationSessionId
              );
            const replay = buildEscalatedAlertRecord(
              saved.activeAlertId,
              patientRef.current,
              saved.reason || "3 consecutive abnormal readings",
              vital,
              saved.simulationSessionId,
              saved.escalationLog
            );
            const syncRes = await fetch("/api/alerts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(replay),
            }).catch(() => null);
            if (syncRes?.ok && !cancelled) {
              savePersistedAlarm({ ...saved, syncedToServer: true });
            }
          }

          const res = await fetch(
            `/api/alerts?simulated=true&patientId=${encodeURIComponent(patient.patientId)}`,
            { cache: "no-store" }
          );
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as { alerts: PulseAlertRecord[] };
          const currentSaved = loadPersistedAlarm(patient.patientId);

          if (shouldClearStaleLocalAlarm(currentSaved, data.alerts)) {
            if (currentSaved?.activeAlertId) {
              const matched = data.alerts.find(
                (a) => a.alertId === currentSaved.activeAlertId
              );
              resolvePatientAlarmHistoryEntry(
                patient.patientId,
                currentSaved.activeAlertId,
                resolveActorToStatus(matched?.acknowledgedBy ?? "Doctor", false),
                matched?.acknowledgedBy ?? "Clinician / Family Responder",
                matched?.acknowledgedAt ?? new Date().toISOString()
              );
            }
            stopAlarmLocally(true);
            return;
          }

          const activeServerAlert = data.alerts.find((a) => a.status === "ACTIVE");
          if (activeServerAlert && !cancelled) {
            const hydratedPreset =
              saved?.preset && saved.preset !== "NORMAL"
                ? saved.preset
                : inferPresetFromReason(activeServerAlert.triggerReason);
            const hydratedVital: VitalReading = {
              clientEventId: `alert-${activeServerAlert.alertId}`,
              patientId: activeServerAlert.patientId,
              pulseBpm: activeServerAlert.latestVital.pulseBpm,
              spo2Pct: activeServerAlert.latestVital.spo2Pct,
              systolicBp: activeServerAlert.latestVital.systolicBp,
              diastolicBp: activeServerAlert.latestVital.diastolicBp,
              deviceTimestamp: activeServerAlert.latestVital.deviceTimestamp,
              isSimulated: true,
              simulationSessionId: activeServerAlert.simulationSessionId,
              syncStatus: "Synced",
            };
            const hydratedLog =
              activeServerAlert.escalationLog ??
              saved?.escalationLog ??
              createStage2EscalationLog(
                patientRef.current.name,
                activeServerAlert.triggerReason,
                patientRef.current.emergencyContacts,
                hydratedVital
              );

            setSessionId(activeServerAlert.simulationSessionId);
            sessionIdRef.current = activeServerAlert.simulationSessionId;
            setActiveAlertId(activeServerAlert.alertId);
            activeAlertIdRef.current = activeServerAlert.alertId;
            setTriggerReason(activeServerAlert.triggerReason);
            triggerReasonRef.current = activeServerAlert.triggerReason;
            setPreset(hydratedPreset);
            presetRef.current = hydratedPreset;
            streakRef.current = 3;
            setAbnormalStreak(3);
            latestVitalRef.current = hydratedVital;
            setEscalationLog(hydratedLog);
            escalationLogRef.current = hydratedLog;

            const isStage3 = Boolean(hydratedLog.callEscalatedAt);
            setAlarmStage(isStage3 ? "CALL_ESCALATED" : "ESCALATED");
            alarmStageRef.current = isStage3 ? "CALL_ESCALATED" : "ESCALATED";
            if (!isStage3 && hydratedLog.callCountdownEndsAt) {
              callCountdownEndsAtRef.current = hydratedLog.callCountdownEndsAt;
              setCallCountdown(
                Math.max(
                  0,
                  Math.ceil((hydratedLog.callCountdownEndsAt - Date.now()) / 1000)
                )
              );
            }
            ensureAlarmAudio();

            savePersistedAlarm({
              patientId: patient.patientId,
              phase: "ESCALATED",
              preset: hydratedPreset,
              reason: activeServerAlert.triggerReason,
              graceEndsAt: Date.now(),
              callEscalationEndsAt: hydratedLog.callCountdownEndsAt,
              activeAlertId: activeServerAlert.alertId,
              simulationSessionId: activeServerAlert.simulationSessionId,
              latestVital: hydratedVital,
              savedAt: Date.now(),
              syncedToServer: true,
              escalationLog: hydratedLog,
            });
          }
        } catch {
          // Offline or transient poll error; localStorage hydration remains intact.
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [
    patient.patientId,
    effectiveOffline,
    ensureAlarmAudio,
    escalateAlert,
    stopAlarmLocally,
    triggerStage3CallEscalation,
  ]);

  useEffect(() => {
    if (alarmStage === "IDLE" || !audioSuspended) return;
    const onGesture = () => {
      void resumeAlarmAudio();
    };
    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [alarmStage, audioSuspended, resumeAlarmAudio]);

  useEffect(() => {
    return subscribePulseMessages((msg) => {
      if (
        msg.type === "ALERT_ACKNOWLEDGED" &&
        (!activeAlertIdRef.current || msg.alertId === activeAlertIdRef.current)
      ) {
        if (activeAlertIdRef.current) {
          resolvePatientAlarmHistoryEntry(
            patientRef.current.patientId,
            activeAlertIdRef.current,
            resolveActorToStatus(msg.acknowledgedBy, false),
            msg.acknowledgedBy,
            msg.acknowledgedAt
          );
        }
        stopAlarmLocally(true);
      }
    });
  }, [stopAlarmLocally]);

  useEffect(() => {
    if (
      (alarmStage !== "ESCALATED" && alarmStage !== "CALL_ESCALATED") ||
      !activeAlertId ||
      effectiveOffline
    ) {
      return;
    }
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
          resolvePatientAlarmHistoryEntry(
            patient.patientId,
            activeAlertId,
            resolveActorToStatus(matched.acknowledgedBy ?? "Doctor", false),
            matched.acknowledgedBy ?? "Clinician / Family Responder",
            matched.acknowledgedAt ?? new Date().toISOString()
          );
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

  // Stage 1: 15-second Grace Period countdown -> auto-escalate to Stage 2.
  useEffect(() => {
    if (alarmStage !== "GRACE_COUNTDOWN") return;
    const remainingSec = graceEndsAtRef.current
      ? Math.max(0, Math.ceil((graceEndsAtRef.current - Date.now()) / 1000))
      : countdown;
    if (remainingSec <= 0) {
      if (latestVitalRef.current) {
        void escalateAlert(triggerReason, latestVitalRef.current);
      }
      return;
    }
    const timer = setTimeout(() => {
      const next = graceEndsAtRef.current
        ? Math.max(0, Math.ceil((graceEndsAtRef.current - Date.now()) / 1000))
        : Math.max(0, countdown - 1);
      setCountdown(next);
    }, 1000);
    return () => clearTimeout(timer);
  }, [alarmStage, countdown, escalateAlert, triggerReason]);

  // Stage 2: 10-second Stage 3 Auto-Call Countdown -> auto-escalate to Stage 3 (when contacts exist).
  useEffect(() => {
    if (alarmStage !== "ESCALATED") return;
    if (
      patientRef.current.emergencyContacts.length === 0 ||
      callCountdownEndsAtRef.current <= 0
    ) {
      return;
    }
    const remainingSec = Math.max(
      0,
      Math.ceil((callCountdownEndsAtRef.current - Date.now()) / 1000)
    );
    if (remainingSec <= 0) {
      const alertId = activeAlertIdRef.current;
      const vital = latestVitalRef.current;
      if (alertId && vital) {
        void triggerStage3CallEscalation(
          alertId,
          triggerReasonRef.current || "3 consecutive abnormal readings",
          vital,
          escalationLogRef.current
        );
      }
      return;
    }
    const timer = setTimeout(() => {
      const next = Math.max(
        0,
        Math.ceil((callCountdownEndsAtRef.current - Date.now()) / 1000)
      );
      setCallCountdown(next);
    }, 1000);
    return () => clearTimeout(timer);
  }, [alarmStage, callCountdown, triggerStage3CallEscalation]);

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
          const reason = check.reasons.join(" · ");
          const endsAt = Date.now() + STAGE_1_GRACE_SECONDS * 1000;
          graceEndsAtRef.current = endsAt;
          setTriggerReason(reason);
          triggerReasonRef.current = reason;
          setCountdown(STAGE_1_GRACE_SECONDS);
          setAlarmStage("GRACE_COUNTDOWN");
          alarmStageRef.current = "GRACE_COUNTDOWN";
          ensureAlarmAudio();
          savePersistedAlarm({
            patientId: patient.patientId,
            phase: "PRE_ALERT",
            preset,
            reason,
            graceEndsAt: endsAt,
            activeAlertId: null,
            simulationSessionId: sessionId,
            latestVital: reading,
            savedAt: Date.now(),
            syncedToServer: false,
          });
        }
      } else if (alarmStageRef.current === "IDLE") {
        streakRef.current = 0;
        setAbnormalStreak(0);
      }
    };

    const interval = setInterval(() => void tick(), 2000);
    return () => clearInterval(interval);
  }, [running, preset, patient.patientId, sessionId, onVitalEnqueued, ensureAlarmAudio]);

  const acknowledge = async (actor: string) => {
    const idToAck = activeAlertIdRef.current ?? activeAlertId;
    const wasGrace = alarmStageRef.current === "GRACE_COUNTDOWN";
    const reasonSnapshot = triggerReasonRef.current || "3 consecutive abnormal readings";
    const logSnapshot = escalationLogRef.current ?? undefined;
    const nowIso = new Date().toISOString();

    if (wasGrace) {
      upsertPatientAlarmHistoryEntry(patient.patientId, {
        id: `grace-${Date.now().toString(36)}`,
        patientId: patient.patientId,
        triggerReason: reasonSnapshot,
        createdAt: nowIso,
        resolvedAt: nowIso,
        resolution: "STOPPED_GRACE_PERIOD",
        resolvedBy: actor,
        isSimulated: true,
      });
    } else if (idToAck) {
      upsertPatientAlarmHistoryEntry(patient.patientId, {
        id: idToAck,
        patientId: patient.patientId,
        triggerReason: reasonSnapshot,
        createdAt: logSnapshot?.doctorEscalatedAt ?? nowIso,
        resolvedAt: nowIso,
        resolution: resolveActorToStatus(actor, false),
        resolvedBy: actor,
        isSimulated: true,
        escalationLog: logSnapshot,
      });
    }

    stopAlarmLocally(true);

    if (idToAck) {
      broadcastPulseMessage({
        type: "ALERT_ACKNOWLEDGED",
        alertId: idToAck,
        acknowledgedBy: actor,
        acknowledgedAt: nowIso,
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
    callCountdown,
    escalationLog,
    triggerReason,
    audioSuspended,
    resumeAlarmAudio,
    selectPreset: (nextPreset: SimulationPreset) => {
      const audio = alarmAudioRef.current ?? getSharedAlarmAudio();
      alarmAudioRef.current = audio;
      audio.unlock();
      setPreset(nextPreset);
    },
    toggleRunning: () => {
      const audio = alarmAudioRef.current ?? getSharedAlarmAudio();
      alarmAudioRef.current = audio;
      audio.unlock();
      setRunning((r) => !r);
    },
    acknowledge,
  };
}
