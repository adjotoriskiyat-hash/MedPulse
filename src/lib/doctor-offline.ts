import { mergeEscalationLogs } from "./alarm-escalation";
import {
  buildEscalatedAlertRecord,
  loadPersistedAlarm,
  type PersistedAlarmState,
} from "./alarm-storage";
import {
  getLatestLocalPatient,
  getLocalAudits,
  getPatientLocally,
  getRecentVitalsLocally,
} from "./db";
import { createDemoPatient, DEMO_PATIENT_ID } from "./demo-patient";
import type {
  AuditEventRecord,
  PatientProfile,
  PulseAlertRecord,
  VitalReading,
} from "./types";

export type DoctorSection = "overview" | "alerts" | "activity";

export interface DoctorTabVisibility {
  showOverview: boolean;
  showAlertsQueue: boolean;
  showActivity: boolean;
}

export const DOCTOR_ALERTS_CACHE_PREFIX = "pulsepass:doctor-alerts:";

/** Strictly enforces per-tab rendering on /doctor so Overview never duplicates Alerts or Activity. */
export function getDoctorTabVisibility(
  section: DoctorSection
): DoctorTabVisibility {
  return {
    showOverview: section === "overview",
    showAlertsQueue: section === "alerts",
    showActivity: section === "activity",
  };
}

/** Merge incoming alerts with existing state while preserving local acknowledgements. */
export function mergeDoctorAlerts(
  existing: readonly PulseAlertRecord[],
  incoming: readonly PulseAlertRecord[]
): PulseAlertRecord[] {
  const map = new Map<string, PulseAlertRecord>();
  for (const alert of existing) {
    map.set(alert.alertId, alert);
  }
  for (const alert of incoming) {
    const prev = map.get(alert.alertId);
    const mergedLog = mergeEscalationLogs(prev?.escalationLog, alert.escalationLog);
    if (prev?.status === "ACKNOWLEDGED" && alert.status === "ACTIVE") {
      map.set(alert.alertId, {
        ...prev,
        ...(mergedLog ? { escalationLog: mergedLog } : {}),
      });
      continue;
    }
    map.set(alert.alertId, {
      ...alert,
      ...(mergedLog ? { escalationLog: mergedLog } : {}),
    });
  }
  return Array.from(map.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function saveDoctorAlertsCache(
  patientId: string,
  alerts: readonly PulseAlertRecord[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${DOCTOR_ALERTS_CACHE_PREFIX}${patientId}`,
      JSON.stringify(alerts.slice(0, 30))
    );
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function loadDoctorAlertsCache(patientId: string): PulseAlertRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      `${DOCTOR_ALERTS_CACHE_PREFIX}${patientId}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PulseAlertRecord[]) : [];
  } catch {
    return [];
  }
}

export interface DoctorOfflineSnapshot {
  patientId: string;
  vitals: VitalReading[];
  alerts: PulseAlertRecord[];
  auditEvents: AuditEventRecord[];
  hasLocalData: boolean;
}

export interface DoctorOfflineDeps {
  getRecentVitals: (patientId: string, limit?: number) => Promise<VitalReading[]>;
  getLocalAudits: (patientId: string) => Promise<AuditEventRecord[]>;
  getPatient: (patientId: string) => Promise<PatientProfile | null>;
  getLatestPatient: () => Promise<PatientProfile | null>;
  loadPersistedAlarm: (patientId?: string) => PersistedAlarmState | null;
  loadCachedAlerts: (patientId: string) => PulseAlertRecord[];
}

const DEFAULT_OFFLINE_DEPS: DoctorOfflineDeps = {
  getRecentVitals: getRecentVitalsLocally,
  getLocalAudits,
  getPatient: getPatientLocally,
  getLatestPatient: getLatestLocalPatient,
  loadPersistedAlarm,
  loadCachedAlerts: loadDoctorAlertsCache,
};

/**
 * Resolves the active patientId on this device so `/doctor` tracks whichever profile
 * (Adaora, Tunde, Zainab, or custom) was most recently active on `/` or has an active alarm.
 */
export async function resolveActiveDoctorPatientId(
  explicitPatientId?: string,
  deps: Pick<DoctorOfflineDeps, "getLatestPatient" | "loadPersistedAlarm"> = DEFAULT_OFFLINE_DEPS
): Promise<string> {
  if (explicitPatientId) {
    return explicitPatientId;
  }
  const activeAlarm = deps.loadPersistedAlarm();
  if (activeAlarm?.patientId) {
    return activeAlarm.patientId;
  }
  const latestPatient = await deps.getLatestPatient();
  if (latestPatient?.patientId) {
    return latestPatient.patientId;
  }
  return DEMO_PATIENT_ID;
}

/**
 * Hydrates `/doctor` from local IndexedDB (`Dexie`) + persisted alarm/alert cache
 * when offline or when API requests fail on the same device.
 */
export async function loadDoctorOfflineSnapshot(
  explicitPatientId?: string,
  deps: DoctorOfflineDeps = DEFAULT_OFFLINE_DEPS
): Promise<DoctorOfflineSnapshot> {
  const effectivePatientId = await resolveActiveDoctorPatientId(
    explicitPatientId,
    deps
  );

  const recentVitals = await deps.getRecentVitals(effectivePatientId, 40);
  const simulatedVitals = recentVitals
    .filter((v) => v.isSimulated)
    .sort((a, b) => a.deviceTimestamp.localeCompare(b.deviceTimestamp));
  const vitals = simulatedVitals.length > 0 ? simulatedVitals : recentVitals;

  const auditEvents = await deps.getLocalAudits(effectivePatientId);
  const cachedAlerts = deps.loadCachedAlerts(effectivePatientId);

  const localAlerts: PulseAlertRecord[] = [...cachedAlerts];
  const savedAlarm = deps.loadPersistedAlarm(effectivePatientId);
  if (savedAlarm && savedAlarm.phase === "ESCALATED") {
    const alertId =
      savedAlarm.activeAlertId ?? `local-alarm-${savedAlarm.simulationSessionId}`;
    const existingEntry = localAlerts.find((a) => a.alertId === alertId);
    if (!existingEntry) {
      const patient =
        (await deps.getPatient(effectivePatientId)) ?? createDemoPatient();
      const latestVital = savedAlarm.latestVital ?? vitals[vitals.length - 1] ?? null;
      if (latestVital) {
        localAlerts.push(
          buildEscalatedAlertRecord(
            alertId,
            patient,
            savedAlarm.reason || "3 consecutive abnormal readings",
            latestVital,
            savedAlarm.simulationSessionId,
            savedAlarm.escalationLog
          )
        );
      }
    }
  }

  const alerts = mergeDoctorAlerts([], localAlerts);
  return {
    patientId: effectivePatientId,
    vitals,
    alerts,
    auditEvents,
    hasLocalData:
      vitals.length > 0 || alerts.length > 0 || auditEvents.length > 0,
  };
}
