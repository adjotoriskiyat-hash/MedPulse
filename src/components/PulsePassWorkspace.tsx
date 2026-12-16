"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, FileHeart, LayoutDashboard, QrCode, ShieldAlert } from "lucide-react";
import { useCustomProfiles } from "@/hooks/useCustomProfiles";
import { useVitalsSync } from "@/hooks/useVitalsSync";
import { getSharedAlarmAudio } from "@/lib/alarm-audio";
import { hasActiveServerSimulatedAlert, loadPersistedAlarm } from "@/lib/alarm-storage";
import { getLatestLocalPatient, savePatientLocally } from "@/lib/db";
import { createCustomPatientClient, loadDemoPresetClient } from "@/lib/patient-client";
import type { PatientProfile, VitalReading } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { AppShell, type ShellNavItem } from "./AppShell";
import { CreateCustomPatientModal } from "./CreateCustomPatientModal";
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
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [networkBlackout, setNetworkBlackout] = useState(false);
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);
  const [liveVital, setLiveVital] = useState<VitalReading | null>(null);
  const [alarmStage, setAlarmStage] = useState<AlarmStage>("IDLE");

  const { browserOffline, effectiveOffline, queuedCount, syncStatus, lastSyncNote, refreshQueueCount, syncPendingVitals, handleVitalEnqueued } =
    useVitalsSync(networkBlackout, setStorageMode);
  const { customProfiles, upsertCustomProfile, removeCustomProfile } =
    useCustomProfiles(effectiveOffline, setStorageMode);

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
    })();
  }, [refreshQueueCount, syncAlarmStateForPatient]);

  const selectTab = useCallback((next: TabId) => {
    setActiveTab(next);
    if (next === "simulator") setSimulatorVisited(true);
  }, []);

  const activatePatient = useCallback(async (next: PatientProfile) => {
    getSharedAlarmAudio().stop();
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    await savePatientLocally(stamped);
    upsertCustomProfile(stamped);
    setLiveVital(null);
    setAlarmStage("IDLE");
    setPatient(next);
    await syncAlarmStateForPatient(next.patientId);
  }, [syncAlarmStateForPatient, upsertCustomProfile]);

  const handleSelectDemoPreset = async (presetId?: string) => {
    setLoadingDemo(true);
    const { patient: loaded, mode } = await loadDemoPresetClient(presetId, effectiveOffline);
    if (mode) setStorageMode(mode);
    await activatePatient(loaded);
    setLoadingDemo(false);
  };

  const handleCreateCustomPatient = async (draft: PatientProfile) => {
    const { patient: saved, mode } = await createCustomPatientClient(draft, effectiveOffline);
    if (mode) setStorageMode(mode);
    await activatePatient(saved);
  };

  const handleRemoveCustomProfile = async (patientId: string) => {
    await removeCustomProfile(patientId);
    if (patient?.patientId === patientId) await handleSelectDemoPreset();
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
          activePatientId={patient?.patientId}
          loadingDemo={loadingDemo}
          customProfiles={customProfiles}
          onSelectDemoPreset={(presetId) => void handleSelectDemoPreset(presetId)}
          onSelectCustomProfile={(profile) => void activatePatient(profile)}
          onRemoveCustomProfile={(id) => void handleRemoveCustomProfile(id)}
          onOpenCustomModal={() => setCustomModalOpen(true)}
          onSyncNow={() => void syncPendingVitals()}
        />
      }
    >
          {!patient ? (
            <PatientWelcomeCard
              loadingDemo={loadingDemo}
              onSelectDemoPreset={(presetId) => void handleSelectDemoPreset(presetId)}
              onOpenCustomModal={() => setCustomModalOpen(true)}
            />
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewTab key={patient.patientId} patient={patient} effectiveOffline={effectiveOffline} queuedCount={queuedCount} syncStatus={syncStatus} lastSyncNote={lastSyncNote} liveVital={liveVital} alarmStage={alarmStage} onNavigate={selectTab} />
              )}
              {activeTab === "vault" && (
                <MedicalVaultTab
                  key={patient.patientId}
                  patient={patient}
                  isOffline={effectiveOffline}
                  onStorageModeDetected={setStorageMode}
                  onPatientUpdated={async (updated) => {
                    await savePatientLocally(updated);
                    upsertCustomProfile(updated);
                    setPatient(updated);
                  }}
                />
              )}
              {activeTab === "drugs" && <DrugSafetyTab key={patient.patientId} patient={patient} isOffline={effectiveOffline} />}
              {activeTab === "pass" && <ClinicPassTab key={patient.patientId} patient={patient} isOffline={effectiveOffline} />}
              {simulatorVisited && (
                <div className={activeTab === "simulator" ? "block" : "hidden"}>
                  <PulseGuardTab key={patient.patientId} patient={patient} isOffline={browserOffline} networkBlackout={networkBlackout} queuedCount={queuedCount} syncStatus={syncStatus} lastSyncNote={lastSyncNote} onToggleBlackout={() => setNetworkBlackout((b) => !b)} onVitalEnqueued={handleVitalEnqueued} onTriggerSync={syncPendingVitals} onSnapshotChange={(v, s) => { setLiveVital(v); setAlarmStage(s); }} />
                </div>
              )}
            </>
          )}
      <CreateCustomPatientModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreatePatient={handleCreateCustomPatient}
      />
    </AppShell>
  );
}
