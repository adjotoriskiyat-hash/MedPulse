import { z } from "zod";

export const medicationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dosage: z.string().trim().max(120).default(""),
  frequency: z.string().trim().max(120).default(""),
});

export const emergencyContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  relation: z.string().trim().max(80).default(""),
  phone: z.string().trim().min(3).max(40),
});

export const smartActionPlanSchema = z.object({
  title: z.string().trim().min(1).max(160),
  triggers: z.array(z.string().trim().min(1).max(200)).max(20),
  immediateSteps: z.array(z.string().trim().min(1).max(300)).max(20),
  rescueMedication: z.string().trim().max(200).default(""),
  callEmergencyNote: z.string().trim().max(300).default(""),
});

export const patientProfileSchema = z.object({
  patientId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  age: z.coerce.number().int().min(0).max(130),
  bloodGroup: z.string().trim().min(1).max(12),
  allergies: z.array(z.string().trim().min(1).max(120)).max(50),
  chronicConditions: z.array(z.string().trim().min(1).max(120)).max(50),
  medications: z.array(medicationSchema).max(50),
  emergencyContacts: z.array(emergencyContactSchema).max(15),
  smartActionPlan: smartActionPlanSchema,
  version: z.coerce.number().int().min(1),
  updatedAt: z.string().optional(),
  passPin: z
    .string()
    .regex(/^\d{4}$/, "PIN must be exactly 4 digits")
    .optional(),
});

export const vitalItemSchema = z.object({
  clientEventId: z.string().trim().min(8).max(100),
  patientId: z.string().trim().min(1).max(80),
  pulseBpm: z.coerce.number().min(20).max(260),
  spo2Pct: z.coerce.number().min(40).max(100),
  systolicBp: z.coerce.number().min(40).max(280),
  diastolicBp: z.coerce.number().min(20).max(200),
  deviceTimestamp: z.string().datetime(),
  isSimulated: z.boolean(),
  simulationSessionId: z.string().trim().max(100).optional(),
});

export const vitalsBatchSchema = z.object({
  readings: z.array(vitalItemSchema).min(1).max(200),
});

export const auditOverrideSchema = z.object({
  patientId: z.string().trim().min(1).max(80),
  medicationQueried: z.string().trim().min(1).max(150),
  matchedRuleIds: z.array(z.string().trim().min(1).max(100)).default([]),
  clinicianName: z.string().trim().min(2, "Clinician name is required").max(120),
  clinicianRole: z.string().trim().min(2, "Clinician role is required").max(120),
  overrideReason: z
    .string()
    .trim()
    .min(5, "A written clinical reason is required")
    .max(600),
});

export const escalationRecipientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  relation: z.string().trim().max(80).default(""),
  phone: z.string().trim().min(3).max(40),
});

export const alarmEscalationLogSchema = z.object({
  mode: z.literal("simulated").default("simulated"),
  doctorEscalatedAt: z.string().nullable().default(null),
  smsDispatchedAt: z.string().nullable().default(null),
  smsMessage: z.string().max(600).nullable().default(null),
  smsRecipients: z.array(escalationRecipientSchema).max(15).default([]),
  callCountdownEndsAt: z.number().nullable().default(null),
  callEscalatedAt: z.string().nullable().default(null),
  callRecipients: z.array(escalationRecipientSchema).max(15).default([]),
});

export const pulseAlertCreateSchema = z.object({
  alertId: z.string().trim().min(6).max(100).optional(),
  patientId: z.string().trim().min(1).max(80),
  patientName: z.string().trim().min(1).max(120),
  triggerReason: z.string().trim().min(3).max(300),
  consecutiveAbnormalCount: z.coerce.number().int().min(3).max(50),
  latestVital: z.object({
    pulseBpm: z.coerce.number(),
    spo2Pct: z.coerce.number(),
    systolicBp: z.coerce.number(),
    diastolicBp: z.coerce.number(),
    deviceTimestamp: z.string(),
  }),
  smartActionPlan: smartActionPlanSchema,
  isSimulated: z.boolean().default(true),
  simulationSessionId: z.string().trim().min(1).max(100),
  escalationLog: alarmEscalationLogSchema.optional(),
});
