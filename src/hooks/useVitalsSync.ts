"use client";

import { useCallback, useEffect, useState } from "react";
import { getPendingVitalsLocally, markVitalsSyncStatus } from "@/lib/db";
import type { SyncStatus, VitalReading } from "@/lib/types";

export function useVitalsSync(networkBlackout: boolean) {
  const [browserOffline, setBrowserOffline] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("Synced");
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);

  const effectiveOffline = browserOffline || networkBlackout;

  const refreshQueueCount = useCallback(async () => {
    const pending = await getPendingVitalsLocally();
    setQueuedCount(pending.length);
    if (pending.length > 0) {
      setSyncStatus((prev) => (prev === "Synced" ? "Queued" : prev));
    }
  }, []);

  const syncPendingVitals = useCallback(async () => {
    if (browserOffline || networkBlackout) return;
    const pending = await getPendingVitalsLocally();
    if (pending.length === 0) {
      setQueuedCount(0);
      setSyncStatus("Synced");
      return;
    }

    const ids = pending.map((v) => v.clientEventId);
    setSyncStatus("Syncing");
    await markVitalsSyncStatus(ids, "Syncing");

    try {
      const response = await fetch("/api/vitals/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          readings: pending.map((v) => ({
            clientEventId: v.clientEventId,
            patientId: v.patientId,
            pulseBpm: v.pulseBpm,
            spo2Pct: v.spo2Pct,
            systolicBp: v.systolicBp,
            diastolicBp: v.diastolicBp,
            deviceTimestamp: v.deviceTimestamp,
            isSimulated: v.isSimulated,
            simulationSessionId: v.simulationSessionId,
          })),
        }),
      });

      if (!response.ok) {
        await markVitalsSyncStatus(ids, "Needs attention", "Server rejected batch");
        setSyncStatus("Needs attention");
        return;
      }

      const summary = (await response.json()) as {
        insertedCount: number;
        deduplicatedCount: number;
      };
      await markVitalsSyncStatus(ids, "Synced");
      setQueuedCount(0);
      setSyncStatus("Synced");
      setLastSyncNote(
        `Synced ${summary.insertedCount} new (${summary.deduplicatedCount} deduplicated)`
      );
    } catch {
      await markVitalsSyncStatus(ids, "Needs attention", "Network failure");
      setSyncStatus("Needs attention");
    }
  }, [browserOffline, networkBlackout]);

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

  useEffect(() => {
    if (!effectiveOffline) {
      void syncPendingVitals();
    }
  }, [effectiveOffline, syncPendingVitals]);

  const handleVitalEnqueued = useCallback(
    async (_reading: VitalReading) => {
      void _reading;
      if (effectiveOffline) {
        const pending = await getPendingVitalsLocally();
        setQueuedCount(pending.length);
        setSyncStatus("Queued");
      } else {
        await syncPendingVitals();
      }
    },
    [effectiveOffline, syncPendingVitals]
  );

  return {
    browserOffline,
    effectiveOffline,
    queuedCount,
    syncStatus,
    lastSyncNote,
    refreshQueueCount,
    syncPendingVitals,
    handleVitalEnqueued,
  };
}
