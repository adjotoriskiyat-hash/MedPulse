import { VitalModel, type VitalDocument } from "../models";
import { connectToDatabase } from "../mongodb";
import type { VitalReading } from "../types";
import { getMemoryStore } from "./memory-state";

export interface VitalSyncInput {
  clientEventId: string;
  patientId: string;
  pulseBpm: number;
  spo2Pct: number;
  systolicBp: number;
  diastolicBp: number;
  deviceTimestamp: string;
  isSimulated: boolean;
  simulationSessionId?: string;
}

export interface VitalSyncSummary {
  insertedCount: number;
  deduplicatedCount: number;
  syncedIds: string[];
  mode: "mongodb" | "memory";
}

function toPublicVital(doc: VitalDocument): VitalReading {
  return {
    clientEventId: doc.clientEventId,
    patientId: doc.patientId,
    pulseBpm: doc.pulseBpm,
    spo2Pct: doc.spo2Pct,
    systolicBp: doc.systolicBp,
    diastolicBp: doc.diastolicBp,
    deviceTimestamp:
      doc.deviceTimestamp instanceof Date
        ? doc.deviceTimestamp.toISOString()
        : String(doc.deviceTimestamp),
    isSimulated: Boolean(doc.isSimulated),
    simulationSessionId: doc.simulationSessionId,
    syncStatus: "Synced",
  };
}

/**
 * Idempotently persists vital logs keyed by unique clientEventId using $setOnInsert + upsert.
 * Replaying the same batch multiple times never creates duplicate records.
 */
export async function syncVitalsBatch(
  readings: VitalSyncInput[]
): Promise<VitalSyncSummary> {
  if (readings.length === 0) {
    const dbStatus = await connectToDatabase();
    return {
      insertedCount: 0,
      deduplicatedCount: 0,
      syncedIds: [],
      mode: dbStatus.mode,
    };
  }

  // Deduplicate identical clientEventIds within the same request payload first.
  const uniqueMap = new Map<string, VitalSyncInput>();
  for (const reading of readings) {
    if (!uniqueMap.has(reading.clientEventId)) {
      uniqueMap.set(reading.clientEventId, reading);
    }
  }
  const uniqueReadings = Array.from(uniqueMap.values());
  const intraBatchDuplicates = readings.length - uniqueReadings.length;

  const dbStatus = await connectToDatabase();
  const now = new Date();

  if (dbStatus.connected) {
    const ops = uniqueReadings.map((item) => ({
      updateOne: {
        filter: { clientEventId: item.clientEventId },
        update: {
          $setOnInsert: {
            clientEventId: item.clientEventId,
            patientId: item.patientId,
            pulseBpm: item.pulseBpm,
            spo2Pct: item.spo2Pct,
            systolicBp: item.systolicBp,
            diastolicBp: item.diastolicBp,
            deviceTimestamp: new Date(item.deviceTimestamp),
            isSimulated: Boolean(item.isSimulated),
            simulationSessionId: item.simulationSessionId,
            receivedAt: now,
          },
        },
        upsert: true,
      },
    }));

    const result = await VitalModel.bulkWrite(ops, { ordered: false });
    const insertedCount = result.upsertedCount ?? 0;
    const deduplicatedCount =
      uniqueReadings.length - insertedCount + intraBatchDuplicates;

    return {
      insertedCount,
      deduplicatedCount,
      syncedIds: uniqueReadings.map((r) => r.clientEventId),
      mode: "mongodb",
    };
  }

  const store = getMemoryStore();
  let insertedCount = 0;
  let existingDuplicates = 0;

  for (const item of uniqueReadings) {
    if (store.vitalsByEventId.has(item.clientEventId)) {
      existingDuplicates += 1;
      continue;
    }
    store.vitalsByEventId.set(item.clientEventId, {
      clientEventId: item.clientEventId,
      patientId: item.patientId,
      pulseBpm: item.pulseBpm,
      spo2Pct: item.spo2Pct,
      systolicBp: item.systolicBp,
      diastolicBp: item.diastolicBp,
      deviceTimestamp: new Date(item.deviceTimestamp),
      isSimulated: Boolean(item.isSimulated),
      simulationSessionId: item.simulationSessionId,
      receivedAt: now,
    });
    insertedCount += 1;
  }

  return {
    insertedCount,
    deduplicatedCount: existingDuplicates + intraBatchDuplicates,
    syncedIds: uniqueReadings.map((r) => r.clientEventId),
    mode: "memory",
  };
}

/**
 * Strictly isolates real clinical vitals (isSimulated: false) from simulated streams (isSimulated: true).
 */
export async function listPatientVitals(
  patientId: string,
  options: { isSimulated: boolean; limit?: number }
): Promise<{ vitals: VitalReading[]; mode: "mongodb" | "memory" }> {
  const limit = options.limit ?? 50;
  const dbStatus = await connectToDatabase();

  if (dbStatus.connected) {
    const docs = await VitalModel.find({
      patientId,
      isSimulated: options.isSimulated,
    })
      .sort({ deviceTimestamp: -1 })
      .limit(limit)
      .lean<VitalDocument[]>();
    return {
      vitals: docs.reverse().map(toPublicVital),
      mode: "mongodb",
    };
  }

  const docs = Array.from(getMemoryStore().vitalsByEventId.values())
    .filter(
      (v) =>
        v.patientId === patientId &&
        Boolean(v.isSimulated) === Boolean(options.isSimulated)
    )
    .sort((a, b) => a.deviceTimestamp.getTime() - b.deviceTimestamp.getTime())
    .slice(-limit);

  return { vitals: docs.map(toPublicVital), mode: "memory" };
}
