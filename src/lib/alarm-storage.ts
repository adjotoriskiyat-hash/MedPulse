"use client";

import type {
  AlarmEscalationLog,
  PatientProfile,
  PulseAlertRecord,
  VitalReading,
} from "./types";
import type { SimulationPreset } from "./vitals-utils";

export const ACTIVE_ALARM_STORAGE_KEY = "pulsepass:active-alarm";
export const MAX_PERSISTED_ALARM_AGE_MS = 30 * 60 * 1000;
const STALE_SYNCED_GRACE_MS = 8_000;

export interface PersistedAlarmState {
  patientId: string;
  phase: "PRE_ALERT" | "ESCALATED";
  preset: SimulationPreset;
  reason: string;
  graceEndsAt: number;
  callEscalationEndsAt?: number | null;
  activeAlertId: string | null;
  simulationSessionId: string;
  latestVital: VitalReading | null;
  savedAt: number;
  syncedToServer: boolean;
  escalationLog?: AlarmEscalationLog;
}

export function isPersistedAlarmStale(
  state: Pick<PersistedAlarmState, "savedAt" | "graceEndsAt">,
  nowMs = Date.now()
): boolean {
  const reference = state.savedAt || state.graceEndsAt;
  return nowMs - reference > MAX_PERSISTED_ALARM_AGE_MS;
}

/**
 * Determines whether a persisted ESCALATED alarm in localStorage is stale
 * because the server alert was already acknowledged or no longer exists.
 */
export function shouldClearStaleLocalAlarm(
  saved: PersistedAlarmState | null,
  serverAlerts: Array<Pick<PulseAlertRecord, "alertId" | "patientId" | "status">>,
  nowMs = Date.now()
): boolean {
  if (!saved || saved.phase !== "ESCALATED") return false;
  if (saved.activeAlertId) {
    const matched = serverAlerts.find((a) => a.alertId === saved.activeAlertId);
    if (matched && matched.status === "ACKNOWLEDGED") {
      return true;
    }
  }
  const hasAnyActiveForPatient = serverAlerts.some(
    (a) => a.patientId === saved.patientId && a.status === "ACTIVE"
  );
  if (
    !hasAnyActiveForPatient &&
    saved.syncedToServer &&
    nowMs - saved.savedAt > STALE_SYNCED_GRACE_MS
  ) {
    return true;
  }
  return false;
}

export function buildEscalatedAlertRecord(
  alertId: string,
  patient: Pick<PatientProfile, "patientId" | "name" | "smartActionPlan">,
  reason: string,
  vital: VitalReading,
  simulationSessionId: string,
  escalationLog?: AlarmEscalationLog
): PulseAlertRecord {
  return {
    alertId,
    patientId: patient.patientId,
    patientName: patient.name,
    status: "ACTIVE",
    triggerReason: reason,
    consecutiveAbnormalCount: 3,
    latestVital: {
      pulseBpm: vital.pulseBpm,
      spo2Pct: vital.spo2Pct,
      systolicBp: vital.systolicBp,
      diastolicBp: vital.diastolicBp,
      deviceTimestamp: vital.deviceTimestamp,
    },
    smartActionPlan: patient.smartActionPlan,
    isSimulated: true,
    simulationSessionId,
    createdAt: new Date().toISOString(),
    acknowledgedAt: null,
    acknowledgedBy: null,
    ...(escalationLog ? { escalationLog } : {}),
  };
}

export function loadPersistedAlarm(patientId?: string): PersistedAlarmState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ALARM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAlarmState>;
    if (
      !parsed ||
      typeof parsed.patientId !== "string" ||
      (parsed.phase !== "PRE_ALERT" && parsed.phase !== "ESCALATED")
    ) {
      return null;
    }
    const graceEndsAt =
      typeof parsed.graceEndsAt === "number" ? parsed.graceEndsAt : Date.now();
    const savedAt =
      typeof parsed.savedAt === "number" ? parsed.savedAt : graceEndsAt;
    if (isPersistedAlarmStale({ savedAt, graceEndsAt })) {
      clearPersistedAlarm();
      return null;
    }
    if (patientId && parsed.patientId !== patientId) return null;
    return {
      patientId: parsed.patientId,
      phase: parsed.phase,
      preset:
        parsed.preset === "ASTHMA_CRISIS" ||
        parsed.preset === "BP_SPIKE" ||
        parsed.preset === "NORMAL"
          ? parsed.preset
          : "ASTHMA_CRISIS",
      reason: typeof parsed.reason === "string" ? parsed.reason : "",
      graceEndsAt,
      callEscalationEndsAt:
        typeof parsed.callEscalationEndsAt === "number"
          ? parsed.callEscalationEndsAt
          : null,
      activeAlertId:
        typeof parsed.activeAlertId === "string" ? parsed.activeAlertId : null,
      simulationSessionId:
        typeof parsed.simulationSessionId === "string"
          ? parsed.simulationSessionId
          : `sim-${Date.now().toString(36)}`,
      latestVital: parsed.latestVital ?? null,
      savedAt,
      syncedToServer: parsed.syncedToServer !== false,
      escalationLog: parsed.escalationLog,
    };
  } catch {
    return null;
  }
}

export function savePersistedAlarm(state: PersistedAlarmState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_ALARM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

export function clearPersistedAlarm(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_ALARM_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export async function hasActiveServerSimulatedAlert(
  patientId: string
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/alerts?simulated=true&patientId=${encodeURIComponent(patientId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { alerts?: Array<{ status: string }> };
    return Boolean(data.alerts?.some((a) => a.status === "ACTIVE"));
  } catch {
    return false;
  }
}
