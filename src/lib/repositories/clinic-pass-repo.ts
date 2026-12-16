import crypto from "crypto";
import {
  AccessLogModel,
  ClinicPassModel,
  type AccessLogDocument,
  type ClinicPassDocument,
} from "../models";
import { connectToDatabase } from "../mongodb";
import {
  generatePassCode,
  generatePassToken,
  hashToken,
  verifyPin,
} from "../security";
import type {
  AccessLogEntry,
  ClinicPassSummary,
  StageOneEmergencyStrip,
  StageTwoClinicalRecord,
} from "../types";
import { getMemoryStore } from "./memory-state";
import { getPatientDocWithPin } from "./patients-repo";
import { listPatientVitals } from "./vitals-repo";

export const PASS_TTL_MS = 15 * 60 * 1000;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 60 * 1000;

function computePassStatus(
  pass: Pick<ClinicPassDocument, "expiresAt" | "revokedAt">,
  nowMs = Date.now()
): "active" | "expired" | "revoked" {
  if (pass.revokedAt) return "revoked";
  if (pass.expiresAt.getTime() <= nowMs) return "expired";
  return "active";
}

function toPassSummary(doc: ClinicPassDocument): ClinicPassSummary {
  return {
    passId: doc.passId,
    passCode: doc.passCode,
    patientId: doc.patientId,
    expiresAt: doc.expiresAt.toISOString(),
    revokedAt: doc.revokedAt ? doc.revokedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    status: computePassStatus(doc),
  };
}

function toAccessLogEntry(doc: AccessLogDocument): AccessLogEntry {
  return {
    id: doc.logId,
    patientId: doc.patientId,
    passId: doc.passId,
    passCode: doc.passCode,
    stage: doc.stage,
    viewedAt: doc.viewedAt.toISOString(),
  };
}

export async function createClinicPass(
  patientId: string,
  ttlMs = PASS_TTL_MS
): Promise<{
  pass: ClinicPassSummary;
  token: string;
  mode: "mongodb" | "memory";
}> {
  const token = generatePassToken();
  const tokenHash = hashToken(token);
  const passId = crypto.randomUUID();
  const passCode = generatePassCode();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);

  const doc: ClinicPassDocument = {
    passId,
    passCode,
    patientId,
    tokenHash,
    expiresAt,
    revokedAt: null,
    failedPinAttempts: 0,
    lockedUntil: null,
    createdAt: now,
  };

  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    await ClinicPassModel.create(doc);
    return { pass: toPassSummary(doc), token, mode: "mongodb" };
  }

  const store = getMemoryStore();
  store.passesById.set(passId, doc);
  store.passesByTokenHash.set(tokenHash, doc);
  return { pass: toPassSummary(doc), token, mode: "memory" };
}

async function recordAccessLog(
  patientId: string,
  passId: string,
  passCode: string,
  stage: "EMERGENCY_STRIP" | "PIN_UNLOCK"
): Promise<void> {
  const entry: AccessLogDocument = {
    logId: crypto.randomUUID(),
    patientId,
    passId,
    passCode,
    stage,
    viewedAt: new Date(),
  };
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    await AccessLogModel.create(entry);
    return;
  }
  getMemoryStore().accessLogs.unshift(entry);
}

async function findPassByToken(token: string): Promise<{
  doc: ClinicPassDocument | null;
  mode: "mongodb" | "memory";
}> {
  const tokenHash = hashToken(token);
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const doc = await ClinicPassModel.findOne({ tokenHash }).lean<ClinicPassDocument>();
    return { doc: doc ?? null, mode: "mongodb" };
  }
  const doc = getMemoryStore().passesByTokenHash.get(tokenHash) ?? null;
  return { doc, mode: "memory" };
}

export type StageOneResult =
  | { ok: true; data: StageOneEmergencyStrip }
  | { ok: false; status: 404 | 410; error: string };

export async function getStageOneEmergencyStrip(
  token: string,
  nowMs = Date.now()
): Promise<StageOneResult> {
  const { doc } = await findPassByToken(token);
  if (!doc) {
    return { ok: false, status: 404, error: "Clinic Pass not found or invalid." };
  }
  const status = computePassStatus(doc, nowMs);
  if (status === "revoked") {
    return { ok: false, status: 410, error: "This Clinic Pass has been revoked by the patient." };
  }
  if (status === "expired") {
    return { ok: false, status: 410, error: "This Clinic Pass has expired (15-minute window elapsed)." };
  }

  const patient = await getPatientDocWithPin(doc.patientId);
  if (!patient) {
    return { ok: false, status: 404, error: "Linked patient vault is unavailable." };
  }

  await recordAccessLog(doc.patientId, doc.passId, doc.passCode, "EMERGENCY_STRIP");

  // Stage 1 strictly returns ONLY blood group, critical allergies, and Smart Action Plan.
  return {
    ok: true,
    data: {
      passId: doc.passId,
      passCode: doc.passCode,
      expiresAt: doc.expiresAt.toISOString(),
      bloodGroup: patient.bloodGroup,
      allergies: [...patient.allergies],
      smartActionPlan: {
        title: patient.smartActionPlan.title,
        triggers: [...patient.smartActionPlan.triggers],
        immediateSteps: [...patient.smartActionPlan.immediateSteps],
        rescueMedication: patient.smartActionPlan.rescueMedication,
        callEmergencyNote: patient.smartActionPlan.callEmergencyNote,
      },
      stage: "EMERGENCY_STRIP",
    },
  };
}

export type StageTwoUnlockResult =
  | { ok: true; data: StageTwoClinicalRecord }
  | { ok: false; status: 401 | 404 | 410 | 429; error: string; retryAfterSeconds?: number; remainingAttempts?: number };

export async function unlockStageTwoWithPin(
  token: string,
  pin: string,
  nowMs = Date.now()
): Promise<StageTwoUnlockResult> {
  const { doc, mode } = await findPassByToken(token);
  if (!doc) {
    return { ok: false, status: 404, error: "Clinic Pass not found or invalid." };
  }
  const status = computePassStatus(doc, nowMs);
  if (status === "revoked") {
    return { ok: false, status: 410, error: "This Clinic Pass has been revoked." };
  }
  if (status === "expired") {
    return { ok: false, status: 410, error: "This Clinic Pass has expired." };
  }

  if (doc.lockedUntil && doc.lockedUntil.getTime() > nowMs) {
    const retryAfterSeconds = Math.ceil((doc.lockedUntil.getTime() - nowMs) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Too many incorrect PIN attempts. Try again in ${retryAfterSeconds}s.`,
      retryAfterSeconds,
    };
  }

  const patient = await getPatientDocWithPin(doc.patientId);
  if (!patient) {
    return { ok: false, status: 404, error: "Linked patient vault is unavailable." };
  }

  const isValid = /^\d{4}$/.test(pin) && verifyPin(pin, patient.passPinHash);
  if (!isValid) {
    const nextAttempts = (doc.failedPinAttempts ?? 0) + 1;
    const shouldLock = nextAttempts >= MAX_PIN_ATTEMPTS;
    const lockedUntil = shouldLock ? new Date(nowMs + PIN_LOCKOUT_MS) : null;

    if (mode === "mongodb") {
      await ClinicPassModel.updateOne(
        { passId: doc.passId },
        {
          $set: {
            failedPinAttempts: shouldLock ? 0 : nextAttempts,
            lockedUntil,
          },
        }
      );
    } else {
      doc.failedPinAttempts = shouldLock ? 0 : nextAttempts;
      doc.lockedUntil = lockedUntil;
    }

    if (shouldLock) {
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect PIN attempts. Pass PIN unlock temporarily locked for 60 seconds.",
        retryAfterSeconds: Math.ceil(PIN_LOCKOUT_MS / 1000),
      };
    }

    return {
      ok: false,
      status: 401,
      error: "Incorrect 4-digit PIN.",
      remainingAttempts: MAX_PIN_ATTEMPTS - nextAttempts,
    };
  }

  if (mode === "mongodb") {
    await ClinicPassModel.updateOne(
      { passId: doc.passId },
      { $set: { failedPinAttempts: 0, lockedUntil: null } }
    );
  } else {
    doc.failedPinAttempts = 0;
    doc.lockedUntil = null;
  }

  await recordAccessLog(doc.patientId, doc.passId, doc.passCode, "PIN_UNLOCK");

  // Strictly fetch non-simulated clinical vitals only (isSimulated: false).
  const { vitals } = await listPatientVitals(doc.patientId, {
    isSimulated: false,
    limit: 30,
  });

  return {
    ok: true,
    data: {
      patientName: patient.name,
      age: patient.age,
      chronicConditions: [...patient.chronicConditions],
      medications: patient.medications.map((m) => ({
        name: m.name,
        dosage: m.dosage,
        frequency: m.frequency,
      })),
      emergencyContacts: patient.emergencyContacts.map((c) => ({
        name: c.name,
        relation: c.relation,
        phone: c.phone,
      })),
      vitalsHistory: vitals,
      unlockedAt: new Date(nowMs).toISOString(),
    },
  };
}

export async function revokeClinicPass(
  passId: string
): Promise<{ ok: boolean; pass?: ClinicPassSummary }> {
  const now = new Date();
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const updated = await ClinicPassModel.findOneAndUpdate(
      { passId },
      { $set: { revokedAt: now } },
      { new: true }
    ).lean<ClinicPassDocument>();
    if (!updated) return { ok: false };
    return { ok: true, pass: toPassSummary(updated) };
  }

  const store = getMemoryStore();
  const doc = store.passesById.get(passId);
  if (!doc) return { ok: false };
  doc.revokedAt = now;
  return { ok: true, pass: toPassSummary(doc) };
}

export async function listPassesAndAccessLogs(patientId: string): Promise<{
  passes: ClinicPassSummary[];
  accessLogs: AccessLogEntry[];
}> {
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const [passDocs, logDocs] = await Promise.all([
      ClinicPassModel.find({ patientId })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean<ClinicPassDocument[]>(),
      AccessLogModel.find({ patientId })
        .sort({ viewedAt: -1 })
        .limit(30)
        .lean<AccessLogDocument[]>(),
    ]);
    return {
      passes: passDocs.map(toPassSummary),
      accessLogs: logDocs.map(toAccessLogEntry),
    };
  }

  const store = getMemoryStore();
  const passes = Array.from(store.passesById.values())
    .filter((p) => p.patientId === patientId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 15)
    .map(toPassSummary);

  const accessLogs = store.accessLogs
    .filter((l) => l.patientId === patientId)
    .slice(0, 30)
    .map(toAccessLogEntry);

  return { passes, accessLogs };
}
