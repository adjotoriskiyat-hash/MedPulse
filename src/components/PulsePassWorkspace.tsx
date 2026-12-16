"use client";

import { useEffect, useState } from "react";
import { Activity, FileHeart, QrCode, ShieldAlert, Sparkles, Stethoscope } from "lucide-react";
import { useVitalsSync } from "@/hooks/useVitalsSync";
import { createDemoPatient, DEMO_PATIENT_ID } from "@/lib/demo-patient";
import { getLatestLocalPatient, savePatientLocally } from "@/lib/db";
import type { PatientProfile } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { DoctorDashboardClient } from "./doctor/DoctorDashboardClient";
import { DrugSafetyTab } from "./drugs/DrugSafetyTab";
import { ClinicPassTab } from "./pass/ClinicPassTab";
import { PulseGuardTab } from "./simulator/PulseGuardTab";
import { MedicalVaultTab } from "./vault/MedicalVaultTab";

type TabId = "vault" | "drugs" | "pass" | "simulator" | "doctor";

export function PulsePassWorkspace() {
  const [activeTab, setActiveTab] = useState<TabId>("vault");
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [networkBlackout, setNetworkBlackout] = useState(false);
  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);

  const {
    browserOffline,
    effectiveOffline,
    queuedCount,
    syncStatus,
    lastSyncNote,
    refreshQueueCount,
    syncPendingVitals,
    handleVitalEnqueued,
  } = useVitalsSync(networkBlackout, setStorageMode);

  useEffect(() => {
    void (async () => {
      const local = await getLatestLocalPatient();
      if (local) setPatient(local);
      await refreshQueueCount();
      if (navigator.onLine) {
        try {
          const res = await fetch("/api/patients", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as { mode?: "mongodb" | "memory" };
            if (data.mode) setStorageMode(data.mode);
          }
        } catch {
          // Offline or transient network error; local IndexedDB stays authoritative.
        }
      }
    })();
  }, [refreshQueueCount]);

  const handleLoadDemoPatient = async () => {
    setLoadingDemo(true);
    const fallbackDemo = createDemoPatient();
    try {
      if (!effectiveOffline) {
        const res = await fetch("/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ loadDemo: true }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            patient: PatientProfile;
            mode?: "mongodb" | "memory";
          };
          if (data.mode) setStorageMode(data.mode);
          await savePatientLocally(data.patient);
          setPatient(data.patient);
          setLoadingDemo(false);
          return;
        }
      }
    } catch {
      // Fallback to local Dexie seeding when offline.
    }
    await savePatientLocally(fallbackDemo);
    setPatient(fallbackDemo);
    setLoadingDemo(false);
  };

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "vault", label: "Medical Vault", icon: <FileHeart className="h-4 w-4" /> },
    { id: "drugs", label: "Drug Safety Guard", icon: <ShieldAlert className="h-4 w-4" /> },
    { id: "pass", label: "QR Pass & SMS", icon: <QrCode className="h-4 w-4" /> },
    { id: "simulator", label: "PulseGuard Simulator", icon: <Activity className="h-4 w-4" /> },
    { id: "doctor", label: "Doctor Dashboard", icon: <Stethoscope className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#0F292E]">
      <AppHeader
        isOffline={browserOffline}
        networkBlackout={networkBlackout}
        queuedVitalsCount={queuedCount}
        syncStatus={syncStatus}
        storageMode={storageMode}
        loadingDemo={loadingDemo}
        onLoadDemoPatient={() => void handleLoadDemoPatient()}
        onSyncNow={() => void syncPendingVitals()}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {!patient ? (
          <div className="rounded-2xl border border-[#0D5C63]/20 bg-white p-8 text-center shadow-xs">
            <h2 className="text-2xl font-bold text-[#0F292E]">
              Offline-First Clinical Vault &amp; Wearable Safety Guard
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#0F292E]/75">
              Load our fictional demo patient (<strong>Adaora Okafor</strong>, O+,
              Penicillin &amp; Ibuprofen allergies, Moderate Persistent Asthma, Smart
              Action Plan) in one click to test every flow immediately.
            </p>
            <button
              type="button"
              onClick={() => void handleLoadDemoPatient()}
              disabled={loadingDemo}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0D5C63] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#0a4b51]"
            >
              <Sparkles className="h-4 w-4" />
              {loadingDemo ? "Loading Demo Patient…" : "Load Demo Patient"}
            </button>
          </div>
        ) : (
          <>
            <nav aria-label="Workspace tabs" className="flex flex-wrap gap-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === tab.id
                      ? "bg-[#0D5C63] text-white shadow-xs"
                      : "border border-[#0F292E]/10 bg-white text-[#0F292E] hover:border-[#0D5C63]/40"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </nav>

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
            {activeTab === "drugs" && (
              <DrugSafetyTab patient={patient} isOffline={effectiveOffline} />
            )}
            {activeTab === "pass" && (
              <ClinicPassTab patient={patient} isOffline={effectiveOffline} />
            )}
            {activeTab === "simulator" && (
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
              />
            )}
            {activeTab === "doctor" && (
              <DoctorDashboardClient
                patientId={patient.patientId || DEMO_PATIENT_ID}
                embedded
                onStorageModeDetected={setStorageMode}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
