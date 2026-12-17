export interface MedicationItem {
  name: string;
  dosage: string;
  frequency: string;
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface SmartActionPlan {
  title: string;
  triggers: string[];
  immediateSteps: string[];
  rescueMedication: string;
  callEmergencyNote: string;
}

export interface PatientProfile {
  patientId: string;
  name: string;
  age: number;
  bloodGroup: string;
  allergies: string[];
  chronicConditions: string[];
  medications: MedicationItem[];
  emergencyContacts: EmergencyContact[];
  smartActionPlan: SmartActionPlan;
  version: number;
  updatedAt: string;
  /** Only sent when setting or updating the PIN; never returned in API responses. */
  passPin?: string;
  hasPinConfigured?: boolean;
}

export type SyncStatus = "Queued" | "Syncing" | "Synced" | "Needs attention";

export interface VitalReading {
  clientEventId: string;
  patientId: string;
  pulseBpm: number;
  spo2Pct: number;
  systolicBp: number;
  diastolicBp: number;
  deviceTimestamp: string;
  isSimulated: boolean;
  simulationSessionId?: string;
  syncStatus: SyncStatus;
  lastError?: string;
}

export interface DrugConflict {
  ruleId: string;
  origin: "local" | "openfda";
  severity: "HIGH" | "MODERATE";
  matchedCategory: string;
  matchedFactor: string;
  matchedTrigger: string;
  reason: string;
  sourceLabel: string;
  excerpt?: string;
}

export interface IncompatibleDrugGroup {
  id: string;
  factorType: "condition" | "allergy" | "medication";
  matchedFactor: string;
  drugClass: string;
  exampleDrugs: string[];
  reason: string;
  severity: "HIGH" | "MODERATE";
  sourceLabel: string;
}

export interface OpenFdaSummary {
  status: "matched" | "not_found" | "unavailable" | "skipped_offline";
  resolvedQuery?: string;
  brandName?: string;
  genericName?: string;
  pharmClasses?: string[];
  warningsSnippet?: string;
  boxedWarningSnippet?: string;
  matchedConflictCount?: number;
  sourceUrl?: string;
}

export interface DrugLookupResult {
  query: string;
  resolvedQuery?: string;
  hasConflicts: boolean;
  conflicts: DrugConflict[];
  disclaimer: string;
  checkedAt: string;
  openFda?: OpenFdaSummary;
}

export interface AuditEventRecord {
  id: string;
  patientId: string;
  eventType: "CLINICIAN_OVERRIDE";
  medicationQueried: string;
  matchedRuleIds: string[];
  clinicianName: string;
  clinicianRole: string;
  overrideReason: string;
  createdAt: string;
}

export interface ClinicPassSummary {
  passId: string;
  passCode: string;
  patientId: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  status: "active" | "expired" | "revoked";
}

export interface AccessLogEntry {
  id: string;
  patientId: string;
  passId: string;
  passCode: string;
  stage: "EMERGENCY_STRIP" | "PIN_UNLOCK";
  viewedAt: string;
}

export interface StageOneEmergencyStrip {
  passId: string;
  passCode: string;
  expiresAt: string;
  bloodGroup: string;
  allergies: string[];
  smartActionPlan: SmartActionPlan;
  stage: "EMERGENCY_STRIP";
}

export interface StageTwoClinicalRecord {
  patientName: string;
  age: number;
  chronicConditions: string[];
  medications: MedicationItem[];
  emergencyContacts: EmergencyContact[];
  vitalsHistory: VitalReading[];
  unlockedAt: string;
}

export interface EscalationRecipient {
  name: string;
  relation: string;
  phone: string;
}

export interface AlarmEscalationLog {
  mode: "simulated";
  doctorEscalatedAt: string | null;
  smsDispatchedAt: string | null;
  smsMessage: string | null;
  smsRecipients: EscalationRecipient[];
  callCountdownEndsAt: number | null;
  callEscalatedAt: string | null;
  callRecipients: EscalationRecipient[];
}

export type AlarmResolutionStatus =
  | "ACTIVE"
  | "STOPPED_GRACE_PERIOD"
  | "STOPPED_USER_OKAY"
  | "STOPPED_HELP_ARRIVED"
  | "ACKNOWLEDGED_DOCTOR";

export interface PatientAlarmHistoryEntry {
  id: string;
  patientId: string;
  triggerReason: string;
  createdAt: string;
  resolvedAt: string | null;
  resolution: AlarmResolutionStatus;
  resolvedBy: string | null;
  isSimulated: boolean;
  escalationLog?: AlarmEscalationLog;
}

export interface PulseAlertRecord {
  alertId: string;
  patientId: string;
  patientName: string;
  status: "ACTIVE" | "ACKNOWLEDGED";
  triggerReason: string;
  consecutiveAbnormalCount: number;
  latestVital: {
    pulseBpm: number;
    spo2Pct: number;
    systolicBp: number;
    diastolicBp: number;
    deviceTimestamp: string;
  };
  smartActionPlan: SmartActionPlan;
  isSimulated: boolean;
  simulationSessionId: string;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  escalationLog?: AlarmEscalationLog;
}
