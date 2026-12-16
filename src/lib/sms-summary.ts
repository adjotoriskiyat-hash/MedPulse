import type { PatientProfile } from "./types";

export const MAX_SMS_CHARS = 159;

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  if (maxLen <= 1) return text.slice(0, maxLen);
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildCompactSmsSummary(patient: PatientProfile): string {
  const allergies =
    patient.allergies.length > 0 ? patient.allergies.join(",") : "None listed";
  const condition =
    patient.chronicConditions.length > 0 ? patient.chronicConditions[0] : "None";
  const rescue = patient.smartActionPlan.rescueMedication || "See action plan";

  const fullCandidate = `PULSEPASS ${patient.name} | BG:${patient.bloodGroup} | ALG:${allergies} | COND:${condition} | RESCUE:${rescue}`;
  if (fullCandidate.length <= MAX_SMS_CHARS) {
    return fullCandidate;
  }

  const compactCandidate = `PULSEPASS BG:${patient.bloodGroup} | ALG:${truncate(allergies, 36)} | COND:${truncate(condition, 28)} | ACT:${truncate(rescue, 38)}`;
  return truncate(compactCandidate, MAX_SMS_CHARS);
}

export function buildManualSmsUri(body: string, phoneNumber?: string): string {
  const cleanPhone = phoneNumber ? phoneNumber.replace(/[^+\d]/g, "") : "";
  const encodedBody = encodeURIComponent(body);
  return `sms:${cleanPhone}?body=${encodedBody}`;
}
