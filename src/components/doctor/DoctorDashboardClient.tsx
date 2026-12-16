"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { broadcastPulseMessage, subscribePulseMessages } from "@/lib/broadcast";
import { DEMO_PATIENT_ID } from "@/lib/demo-patient";
import type { PulseAlertRecord, VitalReading } from "@/lib/types";
import { SimulationBanner } from "../SimulationBanner";
import { VitalsChart } from "../simulator/VitalsChart";
import { AlertCardList } from "./AlertCardList";

interface DoctorDashboardClientProps {
  patientId?: string;
  embedded?: boolean;
  onStorageModeDetected?: (mode: "mongodb" | "memory") => void;
}

export function DoctorDashboardClient({
  patientId = DEMO_PATIENT_ID,
  embedded = false,
  onStorageModeDetected,
}: DoctorDashboardClientProps) {
  const [alerts, setAlerts] = useState<PulseAlertRecord[]>([]);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);

  const pollServer = useCallback(async () => {
    try {
      const [alertsRes, vitalsRes] = await Promise.all([
        fetch(`/api/alerts?simulated=true`, { cache: "no-store" }),
        fetch(
          `/api/vitals/sync?patientId=${encodeURIComponent(patientId)}&simulated=true`,
          { cache: "no-store" }
        ),
      ]);
      if (alertsRes.ok) {
        const data = (await alertsRes.json()) as {
          alerts: PulseAlertRecord[];
          mode?: "mongodb" | "memory";
        };
        if (data.mode) {
          setStorageMode(data.mode);
          onStorageModeDetected?.(data.mode);
        }
        setAlerts((prev) => {
          const map = new Map<string, PulseAlertRecord>();
          for (const a of prev) map.set(a.alertId, a);
          for (const a of data.alerts) {
            const existing = map.get(a.alertId);
            if (existing?.status === "ACKNOWLEDGED" && a.status === "ACTIVE") {
              continue;
            }
            map.set(a.alertId, a);
          }
          return Array.from(map.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        });
      }
      if (vitalsRes.ok) {
        const data = (await vitalsRes.json()) as {
          vitals: VitalReading[];
          mode?: "mongodb" | "memory";
        };
        if (data.mode) {
          setStorageMode(data.mode);
          onStorageModeDetected?.(data.mode);
        }
        if (data.vitals.length > 0) setVitals(data.vitals);
      }
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      // BroadcastChannel still updates live across local tabs when offline.
    }
  }, [patientId, onStorageModeDetected]);

  useEffect(() => {
    void pollServer();
    const interval = setInterval(() => void pollServer(), 3000);
    return () => clearInterval(interval);
  }, [pollServer]);

  useEffect(() => {
    return subscribePulseMessages((msg) => {
      if (msg.type === "ALERT_ESCALATED") {
        setAlerts((prev) => [
          msg.alert,
          ...prev.filter((a) => a.alertId !== msg.alert.alertId),
        ]);
      } else if (msg.type === "ALERT_ACKNOWLEDGED") {
        setAlerts((prev) =>
          prev.map((a) =>
            a.alertId === msg.alertId
              ? {
                  ...a,
                  status: "ACKNOWLEDGED",
                  acknowledgedBy: msg.acknowledgedBy,
                  acknowledgedAt: msg.acknowledgedAt,
                }
              : a
          )
        );
      } else if (msg.type === "VITAL_RECORDED" && msg.vital.isSimulated) {
        setVitals((prev) => [...prev.slice(-29), msg.vital]);
      }
    });
  }, []);

  const handleAcknowledge = async (alertId: string) => {
    const now = new Date().toISOString();
    setAlerts((prev) =>
      prev.map((a) =>
        a.alertId === alertId
          ? {
              ...a,
              status: "ACKNOWLEDGED",
              acknowledgedBy: "Clinician / Family Responder",
              acknowledgedAt: now,
            }
          : a
      )
    );

    broadcastPulseMessage({
      type: "ALERT_ACKNOWLEDGED",
      alertId,
      acknowledgedBy: "Clinician / Family Responder",
      acknowledgedAt: now,
    });

    await fetch(`/api/alerts/${encodeURIComponent(alertId)}/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledgedBy: "Clinician / Family Responder" }),
    }).catch(() => {});
  };

  return (
    <section
      className={embedded ? "space-y-4" : "mx-auto max-w-5xl space-y-5 px-4 py-6"}
    >
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C63] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to PulsePass Workspace
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {storageMode === "memory" && (
              <span
                role="status"
                title="MongoDB is currently unreachable; server is using volatile in-memory fallback."
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                In-Memory Fallback
              </span>
            )}
            <span className="text-xs text-[#0F292E]/65">
              Polling /api/alerts + BroadcastChannel · Updated {lastRefreshed || "now"}
            </span>
          </div>
        </div>
      )}

      <SimulationBanner subtitle="Doctor / Family Dashboard — Displaying simulated TEST MODE alerts and synced simulated vitals isolated from real clinical history." />

      <AlertCardList
        alerts={alerts}
        onRefresh={() => void pollServer()}
        onAcknowledge={(id) => void handleAcknowledge(id)}
      />

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-[#0F292E]">
          Synced Simulated Vitals Trend
        </h3>
        <VitalsChart vitals={vitals} />
      </div>
    </section>
  );
}
