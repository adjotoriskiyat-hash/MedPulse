import mongoose, { Schema, type Model } from "mongoose";
import type { AlarmEscalationLog } from "./types";

export interface PatientDocument {
  patientId: string;
  name: string;
  age: number;
  bloodGroup: string;
  allergies: string[];
  chronicConditions: string[];
  medications: { name: string; dosage: string; frequency: string }[];
  emergencyContacts: { name: string; relation: string; phone: string }[];
  smartActionPlan: {
    title: string;
    triggers: string[];
    immediateSteps: string[];
    rescueMedication: string;
    callEmergencyNote: string;
  };
  passPinHash: string;
  version: number;
  updatedAt: Date;
}

export interface VitalDocument {
  clientEventId: string;
  patientId: string;
  pulseBpm: number;
  spo2Pct: number;
  systolicBp: number;
  diastolicBp: number;
  deviceTimestamp: Date;
  isSimulated: boolean;
  simulationSessionId?: string;
  receivedAt: Date;
}

export interface ClinicPassDocument {
  passId: string;
  passCode: string;
  patientId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  failedPinAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
}

export interface AccessLogDocument {
  logId: string;
  patientId: string;
  passId: string;
  passCode: string;
  stage: "EMERGENCY_STRIP" | "PIN_UNLOCK";
  viewedAt: Date;
}

export interface AuditEventDocument {
  eventId: string;
  patientId: string;
  eventType: "CLINICIAN_OVERRIDE";
  medicationQueried: string;
  matchedRuleIds: string[];
  clinicianName: string;
  clinicianRole: string;
  overrideReason: string;
  createdAt: Date;
}

export interface PulseAlertDocument {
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
  smartActionPlan: {
    title: string;
    triggers: string[];
    immediateSteps: string[];
    rescueMedication: string;
    callEmergencyNote: string;
  };
  isSimulated: boolean;
  simulationSessionId: string;
  createdAt: Date;
  acknowledgedAt: Date | null;
  acknowledgedBy: string | null;
  escalationLog?: AlarmEscalationLog;
}

const PatientSchema = new Schema<PatientDocument>(
  {
    patientId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    age: { type: Number, required: true },
    bloodGroup: { type: String, required: true },
    allergies: { type: [String], default: [] },
    chronicConditions: { type: [String], default: [] },
    medications: {
      type: [{ name: String, dosage: String, frequency: String }],
      default: [],
    },
    emergencyContacts: {
      type: [{ name: String, relation: String, phone: String }],
      default: [],
    },
    smartActionPlan: {
      title: { type: String, default: "" },
      triggers: { type: [String], default: [] },
      immediateSteps: { type: [String], default: [] },
      rescueMedication: { type: String, default: "" },
      callEmergencyNote: { type: String, default: "" },
    },
    passPinHash: { type: String, required: true },
    version: { type: Number, required: true, default: 1 },
    updatedAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

const VitalSchema = new Schema<VitalDocument>(
  {
    clientEventId: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    pulseBpm: { type: Number, required: true },
    spo2Pct: { type: Number, required: true },
    systolicBp: { type: Number, required: true },
    diastolicBp: { type: Number, required: true },
    deviceTimestamp: { type: Date, required: true },
    isSimulated: { type: Boolean, required: true, default: false, index: true },
    simulationSessionId: { type: String },
    receivedAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);
VitalSchema.index({ patientId: 1, isSimulated: 1, deviceTimestamp: -1 });

const ClinicPassSchema = new Schema<ClinicPassDocument>(
  {
    passId: { type: String, required: true, unique: true, index: true },
    passCode: { type: String, required: true },
    patientId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    failedPinAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);
ClinicPassSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AccessLogSchema = new Schema<AccessLogDocument>(
  {
    logId: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    passId: { type: String, required: true },
    passCode: { type: String, required: true },
    stage: { type: String, enum: ["EMERGENCY_STRIP", "PIN_UNLOCK"], required: true },
    viewedAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

const AuditEventSchema = new Schema<AuditEventDocument>(
  {
    eventId: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    eventType: { type: String, enum: ["CLINICIAN_OVERRIDE"], required: true },
    medicationQueried: { type: String, required: true },
    matchedRuleIds: { type: [String], default: [] },
    clinicianName: { type: String, required: true },
    clinicianRole: { type: String, required: true },
    overrideReason: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false }
);

const PulseAlertSchema = new Schema<PulseAlertDocument>(
  {
    alertId: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    status: { type: String, enum: ["ACTIVE", "ACKNOWLEDGED"], required: true, default: "ACTIVE" },
    triggerReason: { type: String, required: true },
    consecutiveAbnormalCount: { type: Number, required: true },
    latestVital: {
      pulseBpm: Number,
      spo2Pct: Number,
      systolicBp: Number,
      diastolicBp: Number,
      deviceTimestamp: String,
    },
    smartActionPlan: {
      title: String,
      triggers: [String],
      immediateSteps: [String],
      rescueMedication: String,
      callEmergencyNote: String,
    },
    isSimulated: { type: Boolean, required: true, default: true, index: true },
    simulationSessionId: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
    acknowledgedAt: { type: Date, default: null },
    acknowledgedBy: { type: String, default: null },
    escalationLog: { type: Schema.Types.Mixed, required: false },
  },
  { versionKey: false }
);

export const PatientModel: Model<PatientDocument> =
  (mongoose.models.Patient as Model<PatientDocument>) ||
  mongoose.model<PatientDocument>("Patient", PatientSchema);

export const VitalModel: Model<VitalDocument> =
  (mongoose.models.Vital as Model<VitalDocument>) ||
  mongoose.model<VitalDocument>("Vital", VitalSchema);

export const ClinicPassModel: Model<ClinicPassDocument> =
  (mongoose.models.ClinicPass as Model<ClinicPassDocument>) ||
  mongoose.model<ClinicPassDocument>("ClinicPass", ClinicPassSchema);

export const AccessLogModel: Model<AccessLogDocument> =
  (mongoose.models.AccessLog as Model<AccessLogDocument>) ||
  mongoose.model<AccessLogDocument>("AccessLog", AccessLogSchema);

export const AuditEventModel: Model<AuditEventDocument> =
  (mongoose.models.AuditEvent as Model<AuditEventDocument>) ||
  mongoose.model<AuditEventDocument>("AuditEvent", AuditEventSchema);

export const PulseAlertModel: Model<PulseAlertDocument> =
  (mongoose.models.PulseAlert as Model<PulseAlertDocument>) ||
  mongoose.model<PulseAlertDocument>("PulseAlert", PulseAlertSchema);
