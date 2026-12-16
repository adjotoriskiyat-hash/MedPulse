"use client";

import { useState } from "react";
import { Edit3, ShieldCheck } from "lucide-react";
import { DEMO_PATIENT_ID, DEMO_PATIENT_PIN } from "@/lib/demo-patient";
import type { PatientProfile } from "@/lib/types";
import { PatientEditForm } from "./PatientEditForm";
import { VaultSummaryGrid } from "./VaultSummaryGrid";
import { VersionConflictModal } from "./VersionConflictModal";

interface MedicalVaultTabProps {
  patient: PatientProfile;
  isOffline: boolean;
  onStorageModeDetected?: (mode: "mongodb" | "memory") => void;
  onPatientUpdated: (patient: PatientProfile) => Promise<void>;
}

export function MedicalVaultTab({
  patient,
  isOffline,
  onStorageModeDetected,
  onPatientUpdated,
}: MedicalVaultTabProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    serverPatient: PatientProfile;
    clientPatient: PatientProfile;
  } | null>(null);

  const initial = patient.name.trim().charAt(0).toUpperCase() || "P";

  const persistUpdate = async (draft: PatientProfile) => {
    setSaving(true);
    setStatusMessage(null);

    if (isOffline) {
      await onPatientUpdated({ ...draft, updatedAt: new Date().toISOString() });
      setEditing(false);
      setSaving(false);
      setStatusMessage(
        "Saved to local IndexedDB vault whilst offline. Re-save when online to sync version."
      );
      return;
    }

    try {
      const response = await fetch(
        `/api/patients/${encodeURIComponent(draft.patientId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draft),
        }
      );

      if (response.status === 409) {
        const data = (await response.json()) as {
          serverPatient: PatientProfile;
          clientPatient: PatientProfile;
        };
        setConflict({
          serverPatient: data.serverPatient,
          clientPatient: data.clientPatient,
        });
        setSaving(false);
        return;
      }

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        setStatusMessage(err.error ?? "Unable to save changes to server.");
        setSaving(false);
        return;
      }

      const data = (await response.json()) as {
        patient: PatientProfile;
        mode?: "mongodb" | "memory";
      };
      if (data.mode) onStorageModeDetected?.(data.mode);
      await onPatientUpdated(data.patient);
      setConflict(null);
      setEditing(false);
      setStatusMessage(`Vault saved cleanly (version v${data.patient.version}).`);
    } catch {
      await onPatientUpdated({ ...draft, updatedAt: new Date().toISOString() });
      setEditing(false);
      setStatusMessage("Network unavailable — saved locally in IndexedDB.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#DCE6E4] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#087E83] text-lg font-bold text-white">
              {initial}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[#19343A]">{patient.name}</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEFEB] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#123B43]">
                  <ShieldCheck className="h-3 w-3 text-[#087E83]" />
                  SAVED LOCALLY
                </span>
                <span className="rounded-full bg-[#F5F8F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D8185] ring-1 ring-[#DCE6E4]">
                  v{patient.version}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#6D8185]">
                Age {patient.age} · Offline IndexedDB + MongoDB Atlas sync
                {patient.patientId === DEMO_PATIENT_ID && (
                  <>
                    {" "}
                    · Demo Clinic Pass PIN:{" "}
                    <strong className="text-[#19343A]">{DEMO_PATIENT_PIN}</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#06686C]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Vault
            </button>
          )}
        </div>

        {statusMessage && (
          <p className="mt-3 rounded-xl bg-[#DCEFEB] px-3.5 py-2 text-xs font-medium text-[#123B43]">
            {statusMessage}
          </p>
        )}

        {editing && (
          <div className="mt-4 border-t border-[#DCE6E4] pt-4">
            <PatientEditForm
              patient={patient}
              saving={saving}
              onSave={persistUpdate}
              onCancel={() => setEditing(false)}
            />
          </div>
        )}
      </div>

      {!editing && <VaultSummaryGrid patient={patient} />}

      {conflict && (
        <VersionConflictModal
          serverPatient={conflict.serverPatient}
          clientPatient={conflict.clientPatient}
          resolving={saving}
          onCancel={() => setConflict(null)}
          onKeepServer={async () => {
            await onPatientUpdated(conflict.serverPatient);
            setConflict(null);
            setEditing(false);
            setStatusMessage(
              `Loaded latest server version (v${conflict.serverPatient.version}).`
            );
          }}
          onKeepLocal={() =>
            persistUpdate({
              ...conflict.clientPatient,
              version: conflict.serverPatient.version,
            })
          }
        />
      )}
    </section>
  );
}
