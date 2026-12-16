import Dexie, { type Table } from "dexie";
import type { AuditEventRecord, PatientProfile, SyncStatus, VitalReading } from "./types";

class PulsePassDexieDB extends Dexie {
  patients!: Table<PatientProfile, string>;
  vitalsQueue!: Table<VitalReading, string>;
  auditLogs!: Table<AuditEventRecord, string>;

  constructor() {
    super("PulsePassOfflineDB");
    this.version(1).stores({
      patients: "patientId, updatedAt",
      vitalsQueue: "clientEventId, patientId, syncStatus, deviceTimestamp, isSimulated",
      auditLogs: "id, patientId, createdAt",
    });
  }
}

let dbInstance: PulsePassDexieDB | null = null;

export function getOfflineDb(): PulsePassDexieDB | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (!dbInstance) {
    dbInstance = new PulsePassDexieDB();
  }
  return dbInstance;
}

export async function savePatientLocally(patient: PatientProfile): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  const sanitized: PatientProfile = { ...patient };
  delete sanitized.passPin;
  await db.patients.put(sanitized);
}

export async function getPatientLocally(patientId: string): Promise<PatientProfile | null> {
  const db = getOfflineDb();
  if (!db) return null;
  const record = await db.patients.get(patientId);
  return record ?? null;
}

export async function getLatestLocalPatient(): Promise<PatientProfile | null> {
  const db = getOfflineDb();
  if (!db) return null;
  const list = await db.patients.orderBy("updatedAt").reverse().limit(1).toArray();
  return list[0] ?? null;
}

export async function enqueueVitalLocally(reading: VitalReading): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  await db.vitalsQueue.put(reading);
}

export async function getPendingVitalsLocally(patientId?: string): Promise<VitalReading[]> {
  const db = getOfflineDb();
  if (!db) return [];
  const all = await db.vitalsQueue
    .where("syncStatus")
    .anyOf(["Queued", "Needs attention"])
    .toArray();
  const filtered = patientId ? all.filter((v) => v.patientId === patientId) : all;
  return filtered.sort((a, b) => a.deviceTimestamp.localeCompare(b.deviceTimestamp));
}

export async function recoverInterruptedSyncsLocally(): Promise<number> {
  const db = getOfflineDb();
  if (!db) return 0;
  const stuck = await db.vitalsQueue.where("syncStatus").equals("Syncing").toArray();
  if (stuck.length === 0) return 0;
  await db.transaction("rw", db.vitalsQueue, async () => {
    for (const item of stuck) {
      await db.vitalsQueue.update(item.clientEventId, { syncStatus: "Queued" });
    }
  });
  return stuck.length;
}

export async function markVitalsSyncStatus(
  clientEventIds: string[],
  status: SyncStatus,
  lastError?: string
): Promise<void> {
  const db = getOfflineDb();
  if (!db || clientEventIds.length === 0) return;
  await db.transaction("rw", db.vitalsQueue, async () => {
    for (const id of clientEventIds) {
      await db.vitalsQueue.update(id, { syncStatus: status, lastError });
    }
  });
}

export async function getRecentVitalsLocally(
  patientId: string,
  limit = 40
): Promise<VitalReading[]> {
  const db = getOfflineDb();
  if (!db) return [];
  const records = await db.vitalsQueue.where("patientId").equals(patientId).toArray();
  return records
    .sort((a, b) => a.deviceTimestamp.localeCompare(b.deviceTimestamp))
    .slice(-limit);
}

export async function saveAuditLocally(event: AuditEventRecord): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  await db.auditLogs.put(event);
}

export async function getLocalAudits(patientId: string): Promise<AuditEventRecord[]> {
  const db = getOfflineDb();
  if (!db) return [];
  const list = await db.auditLogs.where("patientId").equals(patientId).toArray();
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
