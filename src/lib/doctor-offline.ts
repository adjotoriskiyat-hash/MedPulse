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
import { createDemoPatient } from "./demo-patient";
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
    if (prev?.status === "ACKNOWLEDGED" && alert.status === "ACTIVE") {
      continue;
    }
    map.set(alert.alertId, alert);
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
 * Hydrates `/doctor` from local IndexedDB (`Dexie`) + persisted alarm/alert cache
 * when offline or when API requests fail on the same device.
 */
export async function loadDoctorOfflineSnapshot(
  patientId: string,
  deps: DoctorOfflineDeps = DEFAULT_OFFLINE_DEPS
): Promise<DoctorOfflineSnapshot> {
  let effectivePatientId = patientId;
  let recentVitals = await deps.getRecentVitals(effectivePatientId, 40);

  if (recentVitals.length === 0) {
    const latestPatient = await deps.getLatestPatient();
    if (latestPatient && latestPatient.patientId !== effectivePatientId) {
      const fallbackVitals = await deps.getRecentVitals(latestPatient.patientId, 40);
      if (fallbackVitals.length > 0) {
        effectivePatientId = latestPatient.patientId;
        recentVitals = fallbackVitals;
      }
    }
  }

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
    const alreadyPresent = localAlerts.some((a) => a.alertId === alertId);
    if (!alreadyPresent) {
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
            savedAlarm.simulationSessionId
          )
        );
      }
    }
  }

  const alerts = mergeDoctorAlerts([], localAlerts);
  return {
    vitals,
    alerts,
    auditEvents,
    hasLocalData:
      vitals.length > 0 || alerts.length > 0 || auditEvents.length > 0,
  };
}
