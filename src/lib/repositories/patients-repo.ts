import { DEMO_PATIENT_PIN, isDemoPatientId } from "../demo-patient";
import { PatientModel, type PatientDocument } from "../models";
import { connectToDatabase } from "../mongodb";
import { hashPin } from "../security";
import type { PatientProfile } from "../types";
import { getMemoryStore } from "./memory-state";

export function toPublicPatient(doc: PatientDocument): PatientProfile {
  return {
    patientId: doc.patientId,
    name: doc.name,
    age: doc.age,
    bloodGroup: doc.bloodGroup,
    allergies: [...doc.allergies],
    chronicConditions: [...doc.chronicConditions],
    medications: doc.medications.map((m) => ({
      name: m.name,
      dosage: m.dosage,
      frequency: m.frequency,
    })),
    emergencyContacts: doc.emergencyContacts.map((c) => ({
      name: c.name,
      relation: c.relation,
      phone: c.phone,
    })),
    smartActionPlan: {
      title: doc.smartActionPlan.title,
      triggers: [...doc.smartActionPlan.triggers],
      immediateSteps: [...doc.smartActionPlan.immediateSteps],
      rescueMedication: doc.smartActionPlan.rescueMedication,
      callEmergencyNote: doc.smartActionPlan.callEmergencyNote,
    },
    version: doc.version,
    updatedAt:
      doc.updatedAt instanceof Date
        ? doc.updatedAt.toISOString()
        : String(doc.updatedAt),
    hasPinConfigured: Boolean(doc.passPinHash),
  };
}

export async function getPatientById(
  patientId: string
): Promise<{ patient: PatientProfile | null; mode: "mongodb" | "memory" }> {
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const found = await PatientModel.findOne({ patientId }).lean<PatientDocument>();
    return { patient: found ? toPublicPatient(found) : null, mode: "mongodb" };
  }
  const store = getMemoryStore();
  const found = store.patients.get(patientId) ?? null;
  return { patient: found ? toPublicPatient(found) : null, mode: "memory" };
}

export async function getPatientDocWithPin(
  patientId: string
): Promise<PatientDocument | null> {
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    return PatientModel.findOne({ patientId }).lean<PatientDocument>();
  }
  return getMemoryStore().patients.get(patientId) ?? null;
}

export async function listPatients(): Promise<{
  patients: PatientProfile[];
  mode: "mongodb" | "memory";
}> {
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const docs = await PatientModel.find({})
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean<PatientDocument[]>();
    return { patients: docs.map(toPublicPatient), mode: "mongodb" };
  }
  const docs = Array.from(getMemoryStore().patients.values()).sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
  );
  return { patients: docs.map(toPublicPatient), mode: "memory" };
}

export async function createOrSeedPatient(
  input: PatientProfile,
  overwriteDemo = false
): Promise<{ patient: PatientProfile; mode: "mongodb" | "memory" }> {
  const dbStatus = await connectToDatabase();
  const now = new Date();
  const pinToHash =
    input.passPin && /^\d{4}$/.test(input.passPin)
      ? input.passPin
      : DEMO_PATIENT_PIN;

  const docData: PatientDocument = {
    patientId: input.patientId,
    name: input.name,
    age: input.age,
    bloodGroup: input.bloodGroup,
    allergies: input.allergies,
    chronicConditions: input.chronicConditions,
    medications: input.medications,
    emergencyContacts: input.emergencyContacts,
    smartActionPlan: input.smartActionPlan,
    passPinHash: hashPin(pinToHash),
    version: Math.max(1, Math.floor(input.version || 1)),
    updatedAt: now,
  };

  if (dbStatus.connected) {
    const existing = await PatientModel.findOne({
      patientId: input.patientId,
    }).lean<PatientDocument>();
    if (existing && !overwriteDemo) {
      return { patient: toPublicPatient(existing), mode: "mongodb" };
    }
    const saved = await PatientModel.findOneAndUpdate(
      { patientId: input.patientId },
      { $set: docData },
      { upsert: true, new: true }
    ).lean<PatientDocument>();
    return { patient: toPublicPatient(saved ?? docData), mode: "mongodb" };
  }

  const store = getMemoryStore();
  const existing = store.patients.get(input.patientId);
  if (existing && !overwriteDemo) {
    return { patient: toPublicPatient(existing), mode: "memory" };
  }
  store.patients.set(input.patientId, docData);
  return { patient: toPublicPatient(docData), mode: "memory" };
}

export type UpdatePatientResult =
  | { ok: true; patient: PatientProfile; mode: "mongodb" | "memory" }
  | {
      ok: false;
      conflict: true;
      serverPatient: PatientProfile;
      mode: "mongodb" | "memory";
    }
  | { ok: false; conflict: false; notFound: true; mode: "mongodb" | "memory" };

export async function updatePatientWithOptimisticConcurrency(
  input: PatientProfile
): Promise<UpdatePatientResult> {
  const dbStatus = await connectToDatabase();
  const expectedVersion = Math.floor(input.version);
  const now = new Date();

  const updateFields: Partial<PatientDocument> = {
    name: input.name,
    age: input.age,
    bloodGroup: input.bloodGroup,
    allergies: input.allergies,
    chronicConditions: input.chronicConditions,
    medications: input.medications,
    emergencyContacts: input.emergencyContacts,
    smartActionPlan: input.smartActionPlan,
    updatedAt: now,
  };

  if (input.passPin && /^\d{4}$/.test(input.passPin)) {
    updateFields.passPinHash = hashPin(input.passPin);
  }

  if (dbStatus.connected) {
    const updated = await PatientModel.findOneAndUpdate(
      { patientId: input.patientId, version: expectedVersion },
      { $set: updateFields, $inc: { version: 1 } },
      { new: true }
    ).lean<PatientDocument>();

    if (updated) {
      return { ok: true, patient: toPublicPatient(updated), mode: "mongodb" };
    }

    const latest = await PatientModel.findOne({
      patientId: input.patientId,
    }).lean<PatientDocument>();

    if (!latest) {
      return { ok: false, conflict: false, notFound: true, mode: "mongodb" };
    }

    return {
      ok: false,
      conflict: true,
      serverPatient: toPublicPatient(latest),
      mode: "mongodb",
    };
  }

  const store = getMemoryStore();
  const existing = store.patients.get(input.patientId);
  if (!existing) {
    return { ok: false, conflict: false, notFound: true, mode: "memory" };
  }

  if (existing.version !== expectedVersion) {
    return {
      ok: false,
      conflict: true,
      serverPatient: toPublicPatient(existing),
      mode: "memory",
    };
  }

  const nextDoc: PatientDocument = {
    ...existing,
    ...updateFields,
    passPinHash: updateFields.passPinHash ?? existing.passPinHash,
    version: existing.version + 1,
    updatedAt: now,
  };
  store.patients.set(input.patientId, nextDoc);
  return { ok: true, patient: toPublicPatient(nextDoc), mode: "memory" };
}

export async function deleteCustomPatientById(
  patientId: string
): Promise<{ deleted: boolean; mode: "mongodb" | "memory" }> {
  if (!patientId || isDemoPatientId(patientId)) {
    return { deleted: false, mode: "memory" };
  }

  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const res = await PatientModel.deleteOne({ patientId });
    return { deleted: res.deletedCount > 0, mode: "mongodb" };
  }

  const deleted = getMemoryStore().patients.delete(patientId);
  return { deleted, mode: "memory" };
}
