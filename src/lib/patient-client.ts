import {
  buildCustomPatientProfile,
  createDemoPatientById,
  DEMO_PATIENT_ID,
} from "./demo-patient";
import type { PatientProfile } from "./types";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

export const CONDITION_CHIPS = [
  "Asthma",
  "Hypertension",
  "Peptic Ulcer",
  "Kidney Disease",
  "Liver Disease",
  "Diabetes",
  "Pregnancy",
];

export const ALLERGY_CHIPS = [
  "Penicillin",
  "Ibuprofen / NSAIDs",
  "Aspirin",
  "Sulfa",
];

export interface CustomPatientFormValues {
  name: string;
  age: string;
  bloodGroup: string;
  conditions: string[];
  customConditions: string;
  allergies: string[];
  customAllergies: string;
  contactName: string;
  contactPhone: string;
}

function splitCsv(text: string): string[] {
  return text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function validateAndBuildCustomPatient(
  values: CustomPatientFormValues
): { ok: true; profile: PatientProfile } | { ok: false; error: string } {
  const trimmedName = values.name.trim();
  if (trimmedName.length < 2) {
    return {
      ok: false,
      error: "Please enter a patient name (at least 2 characters).",
    };
  }
  const parsedAge = Number(values.age);
  if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 130) {
    return { ok: false, error: "Please enter a valid age between 0 and 130." };
  }
  const cName = values.contactName.trim();
  const cPhone = values.contactPhone.trim();
  if ((cName && !cPhone) || (!cName && cPhone)) {
    return {
      ok: false,
      error: "Enter both an emergency contact name and phone, or leave both blank.",
    };
  }
  if (cPhone && cPhone.length < 3) {
    return {
      ok: false,
      error: "Emergency contact phone must be at least 3 characters.",
    };
  }

  return {
    ok: true,
    profile: buildCustomPatientProfile({
      name: trimmedName,
      age: parsedAge,
      bloodGroup: values.bloodGroup,
      chronicConditions: [
        ...values.conditions,
        ...splitCsv(values.customConditions),
      ],
      allergies: [...values.allergies, ...splitCsv(values.customAllergies)],
      emergencyContactName: cName || undefined,
      emergencyContactPhone: cPhone || undefined,
    }),
  };
}

export interface PatientPersistenceResult {
  patient: PatientProfile;
  mode?: "mongodb" | "memory";
}

export async function loadDemoPresetClient(
  presetId: string | undefined,
  effectiveOffline: boolean
): Promise<PatientPersistenceResult> {
  const targetId = presetId || DEMO_PATIENT_ID;
  const fallback = createDemoPatientById(targetId);
  if (effectiveOffline) return { patient: fallback };

  try {
    const res = await fetch("/api/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loadDemo: true, presetId: targetId }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        patient: PatientProfile;
        mode?: "mongodb" | "memory";
      };
      return { patient: data.patient, mode: data.mode };
    }
  } catch {
    // Offline or network failure; local Dexie fallback remains authoritative.
  }

  return { patient: fallback };
}

export async function createCustomPatientClient(
  draft: PatientProfile,
  effectiveOffline: boolean
): Promise<PatientPersistenceResult> {
  if (effectiveOffline) return { patient: draft };

  try {
    const res = await fetch("/api/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        patient: PatientProfile;
        mode?: "mongodb" | "memory";
      };
      return { patient: data.patient, mode: data.mode };
    }
  } catch {
    // Offline fallback: local Dexie stores the custom patient cleanly.
  }

  return { patient: draft };
}
