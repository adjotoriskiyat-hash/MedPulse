import type {
  AccessLogDocument,
  AuditEventDocument,
  ClinicPassDocument,
  PatientDocument,
  PulseAlertDocument,
  VitalDocument,
} from "../models";

export interface MemoryStoreState {
  patients: Map<string, PatientDocument>;
  vitalsByEventId: Map<string, VitalDocument>;
  passesById: Map<string, ClinicPassDocument>;
  passesByTokenHash: Map<string, ClinicPassDocument>;
  accessLogs: AccessLogDocument[];
  auditEvents: AuditEventDocument[];
  alertsById: Map<string, PulseAlertDocument>;
}

declare global {
  var __pulsepassMemoryStore: MemoryStoreState | undefined;
}

export function getMemoryStore(): MemoryStoreState {
  if (!global.__pulsepassMemoryStore) {
    global.__pulsepassMemoryStore = {
      patients: new Map(),
      vitalsByEventId: new Map(),
      passesById: new Map(),
      passesByTokenHash: new Map(),
      accessLogs: [],
      auditEvents: [],
      alertsById: new Map(),
    };
  }
  return global.__pulsepassMemoryStore;
}

export function resetMemoryStore(): void {
  const store = getMemoryStore();
  store.patients.clear();
  store.vitalsByEventId.clear();
  store.passesById.clear();
  store.passesByTokenHash.clear();
  store.accessLogs.length = 0;
  store.auditEvents.length = 0;
  store.alertsById.clear();
}
