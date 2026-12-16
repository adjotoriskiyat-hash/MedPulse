"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, ClipboardList, LayoutDashboard } from "lucide-react";
import { useDoctorAlarmBridge } from "@/hooks/useDoctorAlarmBridge";
import { getSharedAlarmAudio } from "@/lib/alarm-audio";
import {
  clearPersistedAlarm,
  loadPersistedAlarm,
  shouldClearStaleLocalAlarm,
} from "@/lib/alarm-storage";
import { broadcastPulseMessage, subscribePulseMessages } from "@/lib/broadcast";
import { DEMO_PATIENT_ID } from "@/lib/demo-patient";
import type { AccessLogEntry, AuditEventRecord, PulseAlertRecord, VitalReading } from "@/lib/types";
import { AppHeader } from "../AppHeader";
import { AppShell, type ShellNavItem } from "../AppShell";
import { SimulationBanner } from "../SimulationBanner";
import { VitalMetricsStrip } from "../simulator/VitalMetricsStrip";
import { VitalsChart } from "../simulator/VitalsChart";
import { AlertCardList } from "./AlertCardList";
import { DoctorActivityPanel } from "./DoctorActivityPanel";
import { DoctorKpiStrip } from "./DoctorKpiStrip";
import { DoctorPreAlertBanner } from "./DoctorPreAlertBanner";

interface DoctorDashboardClientProps {
  patientId?: string;
}

type DoctorSection = "overview" | "alerts" | "activity";

export function DoctorDashboardClient({
  patientId = DEMO_PATIENT_ID,
}: DoctorDashboardClientProps) {
  const [section, setSection] = useState<DoctorSection>("overview");
  const [alerts, setAlerts] = useState<PulseAlertRecord[]>([]);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLogEntry[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventRecord[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState("");
  const [browserOffline, setBrowserOffline] = useState(false);
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);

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

  const handleBridgeEscalated = useCallback((alert: PulseAlertRecord) => {
    setAlerts((prev) => [alert, ...prev.filter((a) => a.alertId !== alert.alertId)]);
  }, []);

  const { preAlert, dismissPreAlert } = useDoctorAlarmBridge(
    patientId,
    browserOffline,
    handleBridgeEscalated
  );

  const pollServer = useCallback(async () => {
    try {
      const [alertsRes, vitalsRes, passRes, auditRes] = await Promise.all([
        fetch("/api/alerts?simulated=true", { cache: "no-store" }),
        fetch(`/api/vitals/sync?patientId=${encodeURIComponent(patientId)}&simulated=true`, { cache: "no-store" }),
        fetch(`/api/clinic-pass?patientId=${encodeURIComponent(patientId)}`, { cache: "no-store" }),
        fetch(`/api/audit-events?patientId=${encodeURIComponent(patientId)}`, { cache: "no-store" }),
      ]);
      if (alertsRes.ok) {
        const data = (await alertsRes.json()) as { alerts: PulseAlertRecord[]; mode?: "mongodb" | "memory" };
        if (data.mode) setStorageMode(data.mode);
        const saved = loadPersistedAlarm(patientId);
        if (shouldClearStaleLocalAlarm(saved, data.alerts)) {
          getSharedAlarmAudio().stop();
          clearPersistedAlarm();
        }
        setAlerts((prev) => {
          const map = new Map<string, PulseAlertRecord>();
          for (const a of prev) map.set(a.alertId, a);
          for (const a of data.alerts) {
            const existing = map.get(a.alertId);
            if (existing?.status === "ACKNOWLEDGED" && a.status === "ACTIVE") continue;
            map.set(a.alertId, a);
          }
          return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      }
      if (vitalsRes.ok) {
        const data = (await vitalsRes.json()) as { vitals: VitalReading[]; mode?: "mongodb" | "memory" };
        if (data.mode) setStorageMode(data.mode);
        if (data.vitals.length > 0) setVitals(data.vitals);
      }
      if (passRes.ok) {
        setAccessLogs(((await passRes.json()) as { accessLogs: AccessLogEntry[] }).accessLogs);
      }
      if (auditRes.ok) {
        setAuditEvents(((await auditRes.json()) as { events: AuditEventRecord[] }).events);
      }
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      // BroadcastChannel still updates live across local tabs when offline.
    }
  }, [patientId]);

  useEffect(() => {
    void pollServer();
    const interval = setInterval(() => void pollServer(), 3000);
    return () => clearInterval(interval);
  }, [pollServer]);

  useEffect(() => {
    return subscribePulseMessages((msg) => {
      if (msg.type === "ALERT_ESCALATED") {
        setAlerts((prev) => [msg.alert, ...prev.filter((a) => a.alertId !== msg.alert.alertId)]);
      } else if (msg.type === "ALERT_ACKNOWLEDGED") {
        getSharedAlarmAudio().stop();
        clearPersistedAlarm();
        setAlerts((prev) =>
          prev.map((a) =>
            a.alertId === msg.alertId
              ? { ...a, status: "ACKNOWLEDGED", acknowledgedBy: msg.acknowledgedBy, acknowledgedAt: msg.acknowledgedAt }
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
    const actor = "Clinician / Family Responder";
    getSharedAlarmAudio().stop();
    clearPersistedAlarm();
    setAlerts((prev) =>
      prev.map((a) => (a.alertId === alertId ? { ...a, status: "ACKNOWLEDGED", acknowledgedBy: actor, acknowledgedAt: now } : a))
    );
    broadcastPulseMessage({ type: "ALERT_ACKNOWLEDGED", alertId, acknowledgedBy: actor, acknowledgedAt: now });
    await fetch(`/api/alerts/${encodeURIComponent(alertId)}/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledgedBy: actor }),
    }).catch(() => {});
  };

  const activeAlertsCount = alerts.filter((a) => a.status === "ACTIVE").length;
  const navItems: ShellNavItem[] = [
    { id: "overview", label: "Clinical Overview", mobileLabel: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "alerts", label: "Alert Queue", mobileLabel: "Alerts", icon: <BellRing className="h-4 w-4" />, badge: activeAlertsCount > 0 ? String(activeAlertsCount) : undefined, badgeTone: "violet" },
    { id: "activity", label: "Pass & Audit Activity", mobileLabel: "Activity", icon: <ClipboardList className="h-4 w-4" /> },
  ];

  return (
    <AppShell
      workspace="doctor"
      navItems={navItems}
      activeNavId={section}
      onSelectNav={(id) => setSection(id as DoctorSection)}
      header={
        <AppHeader
          pageTitle="Doctor & Family Dashboard"
          pageSubtitle={`Live /api/alerts polling + BroadcastChannel · Updated ${lastRefreshed || "now"}`}
          workspace="doctor"
          isOffline={browserOffline}
          networkBlackout={false}
          queuedVitalsCount={0}
          syncStatus="Synced"
          storageMode={storageMode}
        />
      }
    >
      <SimulationBanner subtitle="Doctor / Family Dashboard — Displaying simulated TEST MODE alerts and synced simulated vitals isolated from real clinical history." />
      <DoctorPreAlertBanner preAlert={preAlert} onDismiss={dismissPreAlert} />
      <DoctorKpiStrip activeAlertsCount={activeAlertsCount} totalAlertsCount={alerts.length} syncedVitalsCount={vitals.length} browserOffline={browserOffline} storageMode={storageMode} lastRefreshed={lastRefreshed} />
      {(section === "overview" || section === "alerts") && (
        <>
          <AlertCardList alerts={alerts} onRefresh={() => void pollServer()} onAcknowledge={(id) => void handleAcknowledge(id)} />
          <VitalMetricsStrip latestVital={vitals[vitals.length - 1] ?? null} abnormalStreak={activeAlertsCount > 0 || preAlert ? 3 : 0} />
          <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#19343A]">Synced Simulated Vital Trends</h3>
              <span className="rounded-full bg-[#6D28D9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">TEST MODE</span>
            </div>
            <VitalsChart vitals={vitals} />
          </div>
        </>
      )}
      {(section === "overview" || section === "activity") && (
        <DoctorActivityPanel accessLogs={accessLogs} auditEvents={auditEvents} />
      )}
    </AppShell>
  );
}
