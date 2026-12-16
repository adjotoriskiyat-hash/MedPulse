import { getOfflineDb, savePatientLocally } from "./db";
import {
  buildCustomPatientProfile,
  createDemoPatientById,
  DEMO_PATIENT_ID,
  isDemoPatientId,
} from "./demo-patient";
import type { PatientProfile } from "./types";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

export const CONDITION_CHIPS = [
  "Asthma",
  "Hypertension",
  "Peptic Ulcer",
  "Gastritis",
  "Kidney Disease",
  "Liver Disease",
  "Diabetes",
  "Pregnancy",
  "Breastfeeding",
  "Glaucoma",
  "Epilepsy",
  "G6PD Deficiency",
  "Heart Failure",
  "Sickle Cell Disease",
  "Gout",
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

const DISMISSED_CUSTOM_IDS_KEY = "pulsepass_dismissed_custom_ids";

function readDismissedCustomIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_CUSTOM_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeDismissedCustomIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DISMISSED_CUSTOM_IDS_KEY,
      JSON.stringify(Array.from(ids))
    );
  } catch {
    // Ignore storage quota errors.
  }
}

/**
 * Merges local Dexie and online server custom patient profiles, excluding built-in
 * demo presets and dismissed IDs, and sorting by most recently updated first.
 */
export function mergeCustomProfiles(
  localProfiles: PatientProfile[],
  serverProfiles: PatientProfile[],
  dismissedIds: Set<string> = new Set()
): PatientProfile[] {
  const byId = new Map<string, PatientProfile>();

  const consider = (profile: PatientProfile) => {
    if (
      !profile?.patientId ||
      isDemoPatientId(profile.patientId) ||
      dismissedIds.has(profile.patientId)
    ) {
      return;
    }
    const existing = byId.get(profile.patientId);
    if (!existing) {
      byId.set(profile.patientId, profile);
      return;
    }
    if (
      profile.version > existing.version ||
      (profile.version === existing.version &&
        (profile.updatedAt || "") > (existing.updatedAt || ""))
    ) {
      byId.set(profile.patientId, profile);
    }
  };

  for (const p of localProfiles) consider(p);
  for (const p of serverProfiles) consider(p);

  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}

export async function listSavedCustomProfilesClient(
  effectiveOffline: boolean,
  onStorageModeDetected?: (mode: "mongodb" | "memory") => void
): Promise<PatientProfile[]> {
  const dismissed = readDismissedCustomIds();
  let localAll: PatientProfile[] = [];
  const db = getOfflineDb();
  if (db) {
    try {
      localAll = await db.patients.toArray();
    } catch {
      localAll = [];
    }
  }

  let serverAll: PatientProfile[] = [];
  if (!effectiveOffline) {
    try {
      const res = await fetch("/api/patients?list=true", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          patients?: PatientProfile[];
          mode?: "mongodb" | "memory";
        };
        if (data.mode && onStorageModeDetected) {
          onStorageModeDetected(data.mode);
        }
        serverAll = data.patients ?? [];

        // Replay pending offline deletions against the server so removed profiles stay gone.
        if (dismissed.size > 0) {
          for (const p of serverAll) {
            if (dismissed.has(p.patientId)) {
              await fetch(
                `/api/patients?patientId=${encodeURIComponent(p.patientId)}`,
                { method: "DELETE" }
              ).catch(() => {});
            }
          }
        }
      }
    } catch {
      // Offline or transient network error; local Dexie list remains authoritative.
    }
  }

  const merged = mergeCustomProfiles(localAll, serverAll, dismissed);
  if (db) {
    const localIds = new Set(localAll.map((p) => p.patientId));
    for (const profile of merged) {
      if (!localIds.has(profile.patientId)) {
        await savePatientLocally(profile).catch(() => {});
      }
    }
  }
  return merged;
}

export async function removeLocalCustomProfileClient(
  patientId: string,
  effectiveOffline = false
): Promise<void> {
  if (!patientId || isDemoPatientId(patientId)) return;

  const dismissed = readDismissedCustomIds();
  dismissed.add(patientId);
  writeDismissedCustomIds(dismissed);

  const db = getOfflineDb();
  if (db) {
    await db.patients.delete(patientId).catch(() => {});
  }

  if (!effectiveOffline) {
    try {
      const res = await fetch(
        `/api/patients?patientId=${encodeURIComponent(patientId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        dismissed.delete(patientId);
        writeDismissedCustomIds(dismissed);
      }
    } catch {
      // Kept in dismissed IDs so it will not resurrect and retries on next online load.
    }
  }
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
