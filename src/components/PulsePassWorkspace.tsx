"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, FileHeart, LayoutDashboard, QrCode, ShieldAlert } from "lucide-react";
import { useVitalsSync } from "@/hooks/useVitalsSync";
import { hasActiveServerSimulatedAlert, loadPersistedAlarm } from "@/lib/alarm-storage";
import { createDemoPatient } from "@/lib/demo-patient";
import { getLatestLocalPatient, savePatientLocally } from "@/lib/db";
import type { PatientProfile, VitalReading } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { AppShell, type ShellNavItem } from "./AppShell";
import { PatientWelcomeCard } from "./PatientWelcomeCard";
import { DrugSafetyTab } from "./drugs/DrugSafetyTab";
import { OverviewTab } from "./overview/OverviewTab";
import { ClinicPassTab } from "./pass/ClinicPassTab";
import type { AlarmStage } from "./simulator/AlarmBanner";
import { PulseGuardTab } from "./simulator/PulseGuardTab";
import { MedicalVaultTab } from "./vault/MedicalVaultTab";

type TabId = "overview" | "vault" | "drugs" | "pass" | "simulator";

const TAB_META: Record<TabId, { title: string; subtitle: string }> = {
  overview: { title: "Overview", subtitle: "Health readiness, latest vitals, and recent activity" },
  vault: { title: "Medical Vault", subtitle: "Offline-first patient record with HTTP 409 concurrency protection" },
  drugs: { title: "Drug Safety", subtitle: "Offline allergy & condition screening with OpenFDA enrichment" },
  simulator: { title: "PulseGuard", subtitle: "Simulated wearable monitoring, continuous chime, and offline queue" },
  pass: { title: "Medical Pass", subtitle: "15-minute zero-PHI QR Clinic Pass and manual SMS-bypass" },
};

export function PulsePassWorkspace() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [simulatorVisited, setSimulatorVisited] = useState(false);
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [networkBlackout, setNetworkBlackout] = useState(false);
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);
  const [liveVital, setLiveVital] = useState<VitalReading | null>(null);
  const [alarmStage, setAlarmStage] = useState<AlarmStage>("IDLE");

  const { browserOffline, effectiveOffline, queuedCount, syncStatus, lastSyncNote, refreshQueueCount, syncPendingVitals, handleVitalEnqueued } =
    useVitalsSync(networkBlackout, setStorageMode);

  const syncAlarmStateForPatient = useCallback(async (patientId: string) => {
    const savedAlarm = loadPersistedAlarm(patientId);
    if (savedAlarm) {
      setAlarmStage(savedAlarm.phase === "ESCALATED" ? "ESCALATED" : "GRACE_COUNTDOWN");
      setSimulatorVisited(true);
    }
    if (!navigator.onLine) return;
    const hasActive = await hasActiveServerSimulatedAlert(patientId);
    if (hasActive) {
      setAlarmStage("ESCALATED");
      setSimulatorVisited(true);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const local = await getLatestLocalPatient();
      if (local) {
        setPatient(local);
        await syncAlarmStateForPatient(local.patientId);
      }
      await refreshQueueCount();
      if (!navigator.onLine) return;
      try {
        const patientsRes = await fetch("/api/patients", { cache: "no-store" });
        if (patientsRes.ok) {
          const data = (await patientsRes.json()) as { mode?: "mongodb" | "memory" };
          if (data.mode) setStorageMode(data.mode);
        }
      } catch {
        // Offline or transient error; local IndexedDB stays authoritative.
      }
    })();
  }, [refreshQueueCount, syncAlarmStateForPatient]);

  const selectTab = useCallback((next: TabId) => {
    setActiveTab(next);
    if (next === "simulator") setSimulatorVisited(true);
  }, []);

  const handleLoadDemoPatient = async () => {
    setLoadingDemo(true);
    const fallbackDemo = createDemoPatient();
    let loaded = fallbackDemo;
    try {
      if (!effectiveOffline) {
        const res = await fetch("/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ loadDemo: true }),
        });
        if (res.ok) {
          const data = (await res.json()) as { patient: PatientProfile; mode?: "mongodb" | "memory" };
          if (data.mode) setStorageMode(data.mode);
          loaded = data.patient;
        }
      }
    } catch {
      // Fallback to local Dexie seeding when offline.
    }
    await savePatientLocally(loaded);
    setPatient(loaded);
    await syncAlarmStateForPatient(loaded.patientId);
    setLoadingDemo(false);
  };

  const navItems: ShellNavItem[] = [
    { id: "overview", label: "Overview", mobileLabel: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "vault", label: "Medical Vault", mobileLabel: "Vault", icon: <FileHeart className="h-4 w-4" /> },
    { id: "drugs", label: "Drug Safety", mobileLabel: "Drugs", icon: <ShieldAlert className="h-4 w-4" /> },
    { id: "simulator", label: "PulseGuard", mobileLabel: "Pulse", icon: <Activity className="h-4 w-4" />, badge: alarmStage !== "IDLE" ? "ALARM" : undefined, badgeTone: "violet" },
    { id: "pass", label: "Medical Pass", mobileLabel: "Pass", icon: <QrCode className="h-4 w-4" /> },
  ];

  const meta = patient ? TAB_META[activeTab] : { title: "PulsePass", subtitle: "Offline-first clinical vault & wearable safety guard" };

  return (
    <AppShell
      workspace="patient"
      navItems={patient ? navItems : []}
      activeNavId={activeTab}
      onSelectNav={(id) => selectTab(id as TabId)}
      header={
        <AppHeader
          pageTitle={meta.title}
          pageSubtitle={meta.subtitle}
          workspace="patient"
          isOffline={browserOffline}
          networkBlackout={networkBlackout}
          queuedVitalsCount={queuedCount}
          syncStatus={syncStatus}
          storageMode={storageMode}
          loadingDemo={loadingDemo}
          onLoadDemoPatient={() => void handleLoadDemoPatient()}
          onSyncNow={() => void syncPendingVitals()}
        />
      }
    >
          {!patient ? (
            <PatientWelcomeCard loadingDemo={loadingDemo} onLoadDemoPatient={() => void handleLoadDemoPatient()} />
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewTab patient={patient} effectiveOffline={effectiveOffline} queuedCount={queuedCount} syncStatus={syncStatus} lastSyncNote={lastSyncNote} liveVital={liveVital} alarmStage={alarmStage} onNavigate={selectTab} />
              )}
              {activeTab === "vault" && (
                <MedicalVaultTab
                  patient={patient}
                  isOffline={effectiveOffline}
                  onStorageModeDetected={setStorageMode}
                  onPatientUpdated={async (updated) => {
                    await savePatientLocally(updated);
                    setPatient(updated);
                  }}
                />
              )}
              {activeTab === "drugs" && <DrugSafetyTab patient={patient} isOffline={effectiveOffline} />}
              {activeTab === "pass" && <ClinicPassTab patient={patient} isOffline={effectiveOffline} />}
              {simulatorVisited && (
                <div className={activeTab === "simulator" ? "block" : "hidden"}>
                  <PulseGuardTab
                    patient={patient}
                    isOffline={browserOffline}
                    networkBlackout={networkBlackout}
                    queuedCount={queuedCount}
                    syncStatus={syncStatus}
                    lastSyncNote={lastSyncNote}
                    onToggleBlackout={() => setNetworkBlackout((b) => !b)}
                    onVitalEnqueued={handleVitalEnqueued}
                    onTriggerSync={syncPendingVitals}
                    onSnapshotChange={(vital, stage) => {
                      setLiveVital(vital);
                      setAlarmStage(stage);
                    }}
                  />
                </div>
              )}
            </>
          )}
    </AppShell>
  );
}
