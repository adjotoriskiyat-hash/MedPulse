"use client";

import { useCallback, useEffect, useState } from "react";
import { useDoctorAlarmBridge } from "@/hooks/useDoctorAlarmBridge";
import { getSharedAlarmAudio } from "@/lib/alarm-audio";
import {
  clearPersistedAlarm,
  loadPersistedAlarm,
  shouldClearStaleLocalAlarm,
} from "@/lib/alarm-storage";
import { broadcastPulseMessage, subscribePulseMessages } from "@/lib/broadcast";
import {
  loadDoctorOfflineSnapshot,
  mergeDoctorAlerts,
  saveDoctorAlertsCache,
} from "@/lib/doctor-offline";
import type {
  AccessLogEntry,
  AuditEventRecord,
  PulseAlertRecord,
  VitalReading,
} from "@/lib/types";

export function useDoctorData(patientId: string) {
  const [alerts, setAlerts] = useState<PulseAlertRecord[]>([]);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLogEntry[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventRecord[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState("");
  const [browserOffline, setBrowserOffline] = useState(false);
  const [usingLocalCache, setUsingLocalCache] = useState(false);
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(
    null
  );

  useEffect(() => {
    setBrowserOffline(!navigator.onLine);
    const onOnline = () => setBrowserOffline(false);
    const onOffline = () => setBrowserOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const hydrateFromLocalDexie = useCallback(async () => {
    try {
      const snap = await loadDoctorOfflineSnapshot(patientId);
      if (snap.vitals.length > 0) {
        setVitals(snap.vitals);
      }
      if (snap.alerts.length > 0) {
        setAlerts((prev) => mergeDoctorAlerts(prev, snap.alerts));
      }
      if (snap.auditEvents.length > 0) {
        setAuditEvents(snap.auditEvents);
      }
      setUsingLocalCache(true);
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      // IndexedDB unavailable in restricted environments.
    }
  }, [patientId]);

  const handleBridgeEscalated = useCallback(
    (alert: PulseAlertRecord) => {
      setAlerts((prev) => {
        const next = mergeDoctorAlerts(prev, [alert]);
        saveDoctorAlertsCache(patientId, next);
        return next;
      });
    },
    [patientId]
  );

  const { preAlert, dismissPreAlert } = useDoctorAlarmBridge(
    patientId,
    browserOffline,
    handleBridgeEscalated
  );

  const pollServer = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await hydrateFromLocalDexie();
      return;
    }

    try {
      const [alertsRes, vitalsRes, passRes, auditRes] = await Promise.all([
        fetch("/api/alerts?simulated=true", { cache: "no-store" }),
        fetch(
          `/api/vitals/sync?patientId=${encodeURIComponent(patientId)}&simulated=true`,
          { cache: "no-store" }
        ),
        fetch(`/api/clinic-pass?patientId=${encodeURIComponent(patientId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/audit-events?patientId=${encodeURIComponent(patientId)}`, {
          cache: "no-store",
        }),
      ]);

      let anyApiSucceeded = false;

      if (alertsRes.ok) {
        anyApiSucceeded = true;
        const data = (await alertsRes.json()) as {
          alerts: PulseAlertRecord[];
          mode?: "mongodb" | "memory";
        };
        if (data.mode) setStorageMode(data.mode);
        const saved = loadPersistedAlarm(patientId);
        if (shouldClearStaleLocalAlarm(saved, data.alerts)) {
          getSharedAlarmAudio().stop();
          clearPersistedAlarm();
        }
        setAlerts((prev) => {
          const next = mergeDoctorAlerts(prev, data.alerts);
          saveDoctorAlertsCache(patientId, next);
          return next;
        });
      }

      if (vitalsRes.ok) {
        anyApiSucceeded = true;
        const data = (await vitalsRes.json()) as {
          vitals: VitalReading[];
          mode?: "mongodb" | "memory";
        };
        if (data.mode) setStorageMode(data.mode);
        if (data.vitals.length > 0) {
          setVitals(data.vitals);
        } else {
          // If remote has no vitals yet (e.g., queued locally offline), merge local Dexie vitals cleanly.
          const snap = await loadDoctorOfflineSnapshot(patientId);
          if (snap.vitals.length > 0) setVitals(snap.vitals);
        }
      }

      if (passRes.ok) {
        anyApiSucceeded = true;
        setAccessLogs(
          ((await passRes.json()) as { accessLogs: AccessLogEntry[] }).accessLogs
        );
      }

      if (auditRes.ok) {
        anyApiSucceeded = true;
        setAuditEvents(
          ((await auditRes.json()) as { events: AuditEventRecord[] }).events
        );
      }

      if (!anyApiSucceeded) {
        await hydrateFromLocalDexie();
        return;
      }

      setUsingLocalCache(false);
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      await hydrateFromLocalDexie();
    }
  }, [hydrateFromLocalDexie, patientId]);

  useEffect(() => {
    void pollServer();
    const interval = setInterval(() => void pollServer(), 3000);
    return () => clearInterval(interval);
  }, [pollServer]);

  useEffect(() => {
    return subscribePulseMessages((msg) => {
      if (msg.type === "ALERT_ESCALATED") {
        setAlerts((prev) => {
          const next = mergeDoctorAlerts(prev, [msg.alert]);
          saveDoctorAlertsCache(patientId, next);
          return next;
        });
      } else if (msg.type === "ALERT_ACKNOWLEDGED") {
        getSharedAlarmAudio().stop();
        clearPersistedAlarm();
        setAlerts((prev) => {
          const next = prev.map((a) =>
            a.alertId === msg.alertId
              ? {
                  ...a,
                  status: "ACKNOWLEDGED" as const,
                  acknowledgedBy: msg.acknowledgedBy,
                  acknowledgedAt: msg.acknowledgedAt,
                }
              : a
          );
          saveDoctorAlertsCache(patientId, next);
          return next;
        });
      } else if (msg.type === "VITAL_RECORDED" && msg.vital.isSimulated) {
        setVitals((prev) => [...prev.slice(-29), msg.vital]);
      }
    });
  }, [patientId]);

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      const now = new Date().toISOString();
      const actor = "Clinician / Family Responder";
      getSharedAlarmAudio().stop();
      clearPersistedAlarm();
      setAlerts((prev) => {
        const next = prev.map((a) =>
          a.alertId === alertId
            ? {
                ...a,
                status: "ACKNOWLEDGED" as const,
                acknowledgedBy: actor,
                acknowledgedAt: now,
              }
            : a
        );
        saveDoctorAlertsCache(patientId, next);
        return next;
      });
      broadcastPulseMessage({
        type: "ALERT_ACKNOWLEDGED",
        alertId,
        acknowledgedBy: actor,
        acknowledgedAt: now,
      });
      await fetch(`/api/alerts/${encodeURIComponent(alertId)}/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledgedBy: actor }),
      }).catch(() => {});
    },
    [patientId]
  );

  return {
    alerts,
    vitals,
    accessLogs,
    auditEvents,
    lastRefreshed,
    browserOffline,
    usingLocalCache,
    storageMode,
    preAlert,
    dismissPreAlert,
    pollServer,
    acknowledgeAlert,
  };
}
