import crypto from "crypto";
import {
  AuditEventModel,
  PulseAlertModel,
  type AuditEventDocument,
  type PulseAlertDocument,
} from "../models";
import { mergeEscalationLogs } from "../alarm-escalation";
import { connectToDatabase } from "../mongodb";
import type { AuditEventRecord, PulseAlertRecord } from "../types";
import { getMemoryStore } from "./memory-state";

function toPublicAudit(doc: AuditEventDocument): AuditEventRecord {
  return {
    id: doc.eventId,
    patientId: doc.patientId,
    eventType: doc.eventType,
    medicationQueried: doc.medicationQueried,
    matchedRuleIds: [...doc.matchedRuleIds],
    clinicianName: doc.clinicianName,
    clinicianRole: doc.clinicianRole,
    overrideReason: doc.overrideReason,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toPublicAlert(doc: PulseAlertDocument): PulseAlertRecord {
  return {
    alertId: doc.alertId,
    patientId: doc.patientId,
    patientName: doc.patientName,
    status: doc.status,
    triggerReason: doc.triggerReason,
    consecutiveAbnormalCount: doc.consecutiveAbnormalCount,
    latestVital: { ...doc.latestVital },
    smartActionPlan: {
      title: doc.smartActionPlan.title,
      triggers: [...doc.smartActionPlan.triggers],
      immediateSteps: [...doc.smartActionPlan.immediateSteps],
      rescueMedication: doc.smartActionPlan.rescueMedication,
      callEmergencyNote: doc.smartActionPlan.callEmergencyNote,
    },
    isSimulated: Boolean(doc.isSimulated),
    simulationSessionId: doc.simulationSessionId,
    createdAt: doc.createdAt.toISOString(),
    acknowledgedAt: doc.acknowledgedAt ? doc.acknowledgedAt.toISOString() : null,
    acknowledgedBy: doc.acknowledgedBy,
    ...(doc.escalationLog ? { escalationLog: doc.escalationLog } : {}),
  };
}

export async function createClinicianOverrideAudit(input: {
  patientId: string;
  medicationQueried: string;
  matchedRuleIds: string[];
  clinicianName: string;
  clinicianRole: string;
  overrideReason: string;
}): Promise<{ event: AuditEventRecord; mode: "mongodb" | "memory" }> {
  const doc: AuditEventDocument = {
    eventId: crypto.randomUUID(),
    patientId: input.patientId,
    eventType: "CLINICIAN_OVERRIDE",
    medicationQueried: input.medicationQueried,
    matchedRuleIds: input.matchedRuleIds,
    clinicianName: input.clinicianName,
    clinicianRole: input.clinicianRole,
    overrideReason: input.overrideReason,
    createdAt: new Date(),
  };

  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    await AuditEventModel.create(doc);
    return { event: toPublicAudit(doc), mode: "mongodb" };
  }

  getMemoryStore().auditEvents.unshift(doc);
  return { event: toPublicAudit(doc), mode: "memory" };
}

export async function listAuditEvents(patientId: string): Promise<AuditEventRecord[]> {
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const docs = await AuditEventModel.find({ patientId })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean<AuditEventDocument[]>();
    return docs.map(toPublicAudit);
  }
  return getMemoryStore()
    .auditEvents.filter((e) => e.patientId === patientId)
    .slice(0, 25)
    .map(toPublicAudit);
}

export async function createPulseAlert(
  input: Omit<PulseAlertRecord, "alertId" | "status" | "createdAt" | "acknowledgedAt" | "acknowledgedBy"> & {
    alertId?: string;
  }
): Promise<{ alert: PulseAlertRecord; mode: "mongodb" | "memory" }> {
  const doc: PulseAlertDocument = {
    alertId: input.alertId ?? crypto.randomUUID(),
    patientId: input.patientId,
    patientName: input.patientName,
    status: "ACTIVE",
    triggerReason: input.triggerReason,
    consecutiveAbnormalCount: input.consecutiveAbnormalCount,
    latestVital: input.latestVital,
    smartActionPlan: input.smartActionPlan,
    isSimulated: Boolean(input.isSimulated),
    simulationSessionId: input.simulationSessionId,
    createdAt: new Date(),
    acknowledgedAt: null,
    acknowledgedBy: null,
    ...(input.escalationLog ? { escalationLog: input.escalationLog } : {}),
  };

  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const { escalationLog: incomingLog, ...insertFields } = doc;
    const updateOps: Record<string, unknown> = { $setOnInsert: insertFields };
    if (incomingLog) {
      updateOps.$set = { escalationLog: incomingLog };
    }
    const saved = await PulseAlertModel.findOneAndUpdate(
      { alertId: doc.alertId },
      updateOps,
      { upsert: true, new: true }
    ).lean<PulseAlertDocument>();
    return { alert: toPublicAlert(saved ?? doc), mode: "mongodb" };
  }

  const store = getMemoryStore();
  const existing = store.alertsById.get(doc.alertId);
  if (!existing) {
    store.alertsById.set(doc.alertId, doc);
  } else if (doc.escalationLog) {
    existing.escalationLog = mergeEscalationLogs(
      existing.escalationLog,
      doc.escalationLog
    );
  }
  return { alert: toPublicAlert(store.alertsById.get(doc.alertId)!), mode: "memory" };
}

export async function listPulseAlerts(options: {
  isSimulated: boolean;
  patientId?: string;
}): Promise<{ alerts: PulseAlertRecord[]; mode: "mongodb" | "memory" }> {
  const dbStatus = await connectToDatabase();
  const filter: Record<string, unknown> = { isSimulated: options.isSimulated };
  if (options.patientId) filter.patientId = options.patientId;

  if (dbStatus.connected) {
    const docs = await PulseAlertModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean<PulseAlertDocument[]>();
    return { alerts: docs.map(toPublicAlert), mode: "mongodb" };
  }

  const docs = Array.from(getMemoryStore().alertsById.values())
    .filter(
      (a) =>
        Boolean(a.isSimulated) === Boolean(options.isSimulated) &&
        (!options.patientId || a.patientId === options.patientId)
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 30);

  return { alerts: docs.map(toPublicAlert), mode: "memory" };
}

export async function acknowledgePulseAlert(
  alertId: string,
  acknowledgedBy: string
): Promise<{ ok: boolean; alert?: PulseAlertRecord }> {
  const now = new Date();
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    const updated = await PulseAlertModel.findOneAndUpdate(
      { alertId },
      { $set: { status: "ACKNOWLEDGED", acknowledgedAt: now, acknowledgedBy } },
      { new: true }
    ).lean<PulseAlertDocument>();
    if (!updated) return { ok: false };
    return { ok: true, alert: toPublicAlert(updated) };
  }

  const doc = getMemoryStore().alertsById.get(alertId);
  if (!doc) return { ok: false };
  doc.status = "ACKNOWLEDGED";
  doc.acknowledgedAt = now;
  doc.acknowledgedBy = acknowledgedBy;
  return { ok: true, alert: toPublicAlert(doc) };
}
