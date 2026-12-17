"use client";

import { useEffect, useState } from "react";
import {
  ALARM_HISTORY_UPDATED_EVENT,
  loadPatientAlarmHistory,
  mergeAlarmHistoryWithServerAlerts,
  savePatientAlarmHistory,
} from "@/lib/alarm-escalation";
import { subscribePulseMessages } from "@/lib/broadcast";
import { getLocalAudits, getRecentVitalsLocally } from "@/lib/db";
import type {
  AccessLogEntry,
  AuditEventRecord,
  PatientAlarmHistoryEntry,
  PulseAlertRecord,
  VitalReading,
} from "@/lib/types";
import type { AlarmStage } from "@/components/simulator/AlarmBanner";

export function useOverviewData(
  patientId: string,
  effectiveOffline: boolean,
  alarmStage: AlarmStage
) {
  const [storedVital, setStoredVital] = useState<VitalReading | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<PulseAlertRecord[]>([]);
  const [alarmHistory, setAlarmHistory] = useState<PatientAlarmHistoryEntry[]>([]);
  const [recentLogs, setRecentLogs] = useState<AccessLogEntry[]>([]);
  const [recentAudits, setRecentAudits] = useState<AuditEventRecord[]>([]);

  useEffect(() => {
    const syncLocalHistory = () => {
      setAlarmHistory(loadPatientAlarmHistory(patientId));
    };
    syncLocalHistory();
    const onHistoryEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ patientId?: string }>).detail;
      if (!detail?.patientId || detail.patientId === patientId) {
        syncLocalHistory();
      }
    };
    window.addEventListener(ALARM_HISTORY_UPDATED_EVENT, onHistoryEvent);
    const unsubBroadcast = subscribePulseMessages((msg) => {
      if (msg.type === "ALERT_ESCALATED") {
        if (msg.alert.patientId === patientId) {
          setActiveAlerts((prev) => [
            msg.alert,
            ...prev.filter((a) => a.alertId !== msg.alert.alertId),
          ]);
        }
        syncLocalHistory();
      } else if (msg.type === "ALERT_ACKNOWLEDGED") {
        setActiveAlerts((prev) => prev.filter((a) => a.alertId !== msg.alertId));
        syncLocalHistory();
      }
    });
    return () => {
      window.removeEventListener(ALARM_HISTORY_UPDATED_EVENT, onHistoryEvent);
      unsubBroadcast();
    };
  }, [patientId, alarmStage]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [localVitals, localAudits] = await Promise.all([
        getRecentVitalsLocally(patientId, 10),
        getLocalAudits(patientId),
      ]);
      if (!active) return;
      if (localVitals.length > 0) setStoredVital(localVitals[localVitals.length - 1]);
      setRecentAudits(localAudits.slice(0, 3));
      const localHistory = loadPatientAlarmHistory(patientId);
      setAlarmHistory(localHistory);

      if (effectiveOffline) return;
      const [alertsRes, passRes, auditRes] = await Promise.all([
        fetch(
          `/api/alerts?simulated=true&patientId=${encodeURIComponent(patientId)}`,
          { cache: "no-store" }
        ).catch(() => null),
        fetch(
          `/api/clinic-pass?patientId=${encodeURIComponent(patientId)}`,
          { cache: "no-store" }
        ).catch(() => null),
        fetch(
          `/api/audit-events?patientId=${encodeURIComponent(patientId)}`,
          { cache: "no-store" }
        ).catch(() => null),
      ]);
      if (!active) return;
      if (alertsRes?.ok) {
        const d = (await alertsRes.json()) as { alerts: PulseAlertRecord[] };
        setActiveAlerts(d.alerts.filter((a) => a.status === "ACTIVE"));
        const merged = mergeAlarmHistoryWithServerAlerts(
          localHistory,
          d.alerts,
          patientId
        );
        setAlarmHistory(merged);
        savePatientAlarmHistory(patientId, merged);
      }
      if (passRes?.ok) {
        const d = (await passRes.json()) as { accessLogs: AccessLogEntry[] };
        setRecentLogs(d.accessLogs.slice(0, 4));
      }
      if (auditRes?.ok) {
        const d = (await auditRes.json()) as { events: AuditEventRecord[] };
        if (d.events.length > 0) setRecentAudits(d.events.slice(0, 3));
      }
    })();
    return () => {
      active = false;
    };
  }, [patientId, effectiveOffline]);

  return {
    storedVital,
    activeAlerts,
    alarmHistory,
    recentLogs,
    recentAudits,
  };
}
