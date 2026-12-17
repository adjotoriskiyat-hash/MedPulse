import type {
  AlarmEscalationLog,
  AlarmResolutionStatus,
  EmergencyContact,
  PatientAlarmHistoryEntry,
  PulseAlertRecord,
  VitalReading,
} from "./types";

export const STAGE_1_GRACE_SECONDS = 15;
export const STAGE_3_CALL_COUNTDOWN_SECONDS = 10;
export const PATIENT_ALARM_HISTORY_PREFIX = "pulsepass:alarm-history:";
export const ALARM_HISTORY_UPDATED_EVENT = "pulsepass:alarm-history-updated";
export const MAX_PATIENT_ALARM_HISTORY = 20;

export function cleanDialNumber(phone: string): string {
  return phone.replace(/[^+\d]/g, "");
}

export function buildTelHref(phone: string): string {
  return `tel:${cleanDialNumber(phone)}`;
}

export function buildSmsHref(phone: string, body: string): string {
  return `sms:${cleanDialNumber(phone)}?body=${encodeURIComponent(body)}`;
}

/** Build the structured alert SMS dispatched to emergency contacts (simulated in Test Mode, ready for 1-tap bystander SMS). */
export function buildEmergencySmsBody(
  patientName: string,
  triggerReason: string,
  vital?: Pick<
    VitalReading,
    "pulseBpm" | "spo2Pct" | "systolicBp" | "diastolicBp"
  > | null
): string {
  const vitalSummary = vital
    ? ` Vitals: SpO2 ${vital.spo2Pct}%, Pulse ${vital.pulseBpm} BPM, BP ${vital.systolicBp}/${vital.diastolicBp} mmHg.`
    : "";
  return `[TEST MODE · PulsePass] Urgent alert for ${patientName}: ${triggerReason}.${vitalSummary} Please check on or call ${patientName} right away, or send someone nearby.`;
}

/** Create the Stage 2 escalation log when the 15s grace timer expires unanswered. */
export function createStage2EscalationLog(
  patientName: string,
  triggerReason: string,
  contacts: readonly EmergencyContact[],
  vital?: Pick<
    VitalReading,
    "pulseBpm" | "spo2Pct" | "systolicBp" | "diastolicBp"
  > | null,
  nowMs = Date.now()
): AlarmEscalationLog {
  const iso = new Date(nowMs).toISOString();
  const recipients = contacts.map((c) => ({
    name: c.name,
    relation: c.relation,
    phone: c.phone,
  }));
  const hasContacts = recipients.length > 0;
  return {
    mode: "simulated",
    doctorEscalatedAt: iso,
    smsDispatchedAt: hasContacts ? iso : null,
    smsMessage: hasContacts
      ? buildEmergencySmsBody(patientName, triggerReason, vital)
      : null,
    smsRecipients: recipients,
    callCountdownEndsAt: hasContacts
      ? nowMs + STAGE_3_CALL_COUNTDOWN_SECONDS * 1000
      : null,
    callEscalatedAt: null,
    callRecipients: [],
  };
}

/** Advance a Stage 2 escalation log to Stage 3 automated emergency call escalation. */
export function advanceToStage3CallEscalation(
  existingLog: AlarmEscalationLog | undefined,
  contacts: readonly EmergencyContact[],
  nowMs = Date.now()
): AlarmEscalationLog {
  const iso = new Date(nowMs).toISOString();
  const recipients = contacts.map((c) => ({
    name: c.name,
    relation: c.relation,
    phone: c.phone,
  }));
  const hasContacts = recipients.length > 0;
  return {
    mode: "simulated",
    doctorEscalatedAt: existingLog?.doctorEscalatedAt ?? iso,
    smsDispatchedAt: existingLog?.smsDispatchedAt ?? (hasContacts ? iso : null),
    smsMessage: existingLog?.smsMessage ?? null,
    smsRecipients:
      existingLog && existingLog.smsRecipients.length > 0
        ? existingLog.smsRecipients
        : recipients,
    callCountdownEndsAt: null,
    callEscalatedAt: hasContacts ? (existingLog?.callEscalatedAt ?? iso) : null,
    callRecipients: hasContacts ? recipients : [],
  };
}

/** Merge two escalation logs, preserving the more advanced Stage 2/3 state. */
export function mergeEscalationLogs(
  a?: AlarmEscalationLog,
  b?: AlarmEscalationLog
): AlarmEscalationLog | undefined {
  if (!a) return b;
  if (!b) return a;
  return {
    mode: "simulated",
    doctorEscalatedAt: a.doctorEscalatedAt ?? b.doctorEscalatedAt,
    smsDispatchedAt: a.smsDispatchedAt ?? b.smsDispatchedAt,
    smsMessage: a.smsMessage ?? b.smsMessage,
    smsRecipients:
      a.smsRecipients.length >= b.smsRecipients.length
        ? a.smsRecipients
        : b.smsRecipients,
    callCountdownEndsAt:
      a.callEscalatedAt || b.callEscalatedAt
        ? null
        : (b.callCountdownEndsAt ?? a.callCountdownEndsAt),
    callEscalatedAt: a.callEscalatedAt ?? b.callEscalatedAt,
    callRecipients:
      a.callRecipients.length >= b.callRecipients.length
        ? a.callRecipients
        : b.callRecipients,
  };
}

/** Map an acknowledgement actor string onto a structured resolution status. */
export function resolveActorToStatus(
  actor: string,
  wasGracePeriod: boolean
): AlarmResolutionStatus {
  if (wasGracePeriod) return "STOPPED_GRACE_PERIOD";
  if (/help\s+has\s+arrived|bystander/i.test(actor)) {
    return "STOPPED_HELP_ARRIVED";
  }
  if (/okay|patient/i.test(actor)) {
    return "STOPPED_USER_OKAY";
  }
  return "ACKNOWLEDGED_DOCTOR";
}

export function formatResolutionLabel(status: AlarmResolutionStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active Now";
    case "STOPPED_GRACE_PERIOD":
      return "Stopped — I'm Okay";
    case "STOPPED_USER_OKAY":
      return "Stopped — I'm Okay";
    case "STOPPED_HELP_ARRIVED":
      return "Stopped — Help Arrived";
    case "ACKNOWLEDGED_DOCTOR":
      return "Acknowledged by Doctor";
  }
}

export function getEscalationTrailChips(
  entry: Pick<PatientAlarmHistoryEntry, "resolution" | "escalationLog">
): string[] {
  if (entry.resolution === "STOPPED_GRACE_PERIOD") {
    return ["Stopped during Grace Period"];
  }
  const chips: string[] = ["Escalated to Doctor"];
  const log = entry.escalationLog;
  if (log?.smsDispatchedAt && log.smsRecipients.length > 0) {
    const n = log.smsRecipients.length;
    chips.push(`SMS Dispatched (${n} ${n === 1 ? "contact" : "contacts"})`);
  }
  if (log?.callEscalatedAt && log.callRecipients.length > 0) {
    const n = log.callRecipients.length;
    chips.push(`Call Escalated (${n} ${n === 1 ? "contact" : "contacts"})`);
  }
  if (
    log &&
    !log.smsDispatchedAt &&
    !log.callEscalatedAt &&
    log.smsRecipients.length === 0
  ) {
    chips.push("No Emergency Contacts Saved");
  }
  return chips;
}

export function loadPatientAlarmHistory(
  patientId: string
): PatientAlarmHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      `${PATIENT_ALARM_HISTORY_PREFIX}${patientId}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as PatientAlarmHistoryEntry[]).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        )
      : [];
  } catch {
    return [];
  }
}

export function savePatientAlarmHistory(
  patientId: string,
  entries: readonly PatientAlarmHistoryEntry[]
): void {
  if (typeof window === "undefined") return;
  try {
    const sorted = [...entries]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_PATIENT_ALARM_HISTORY);
    window.localStorage.setItem(
      `${PATIENT_ALARM_HISTORY_PREFIX}${patientId}`,
      JSON.stringify(sorted)
    );
    window.dispatchEvent(
      new CustomEvent(ALARM_HISTORY_UPDATED_EVENT, { detail: { patientId } })
    );
  } catch {
    // Ignore quota or private browsing errors.
  }
}

export function upsertPatientAlarmHistoryEntry(
  patientId: string,
  entry: PatientAlarmHistoryEntry
): PatientAlarmHistoryEntry[] {
  const existing = loadPatientAlarmHistory(patientId);
  const prev = existing.find((e) => e.id === entry.id);
  const merged: PatientAlarmHistoryEntry = prev
    ? {
        ...prev,
        ...entry,
        createdAt: prev.createdAt || entry.createdAt,
        escalationLog: mergeEscalationLogs(prev.escalationLog, entry.escalationLog),
      }
    : entry;
  const next = [merged, ...existing.filter((e) => e.id !== entry.id)];
  savePatientAlarmHistory(patientId, next);
  return next;
}

export function resolvePatientAlarmHistoryEntry(
  patientId: string,
  alertId: string,
  resolution: AlarmResolutionStatus,
  resolvedBy: string,
  resolvedAt = new Date().toISOString()
): PatientAlarmHistoryEntry[] {
  const existing = loadPatientAlarmHistory(patientId);
  const found = existing.some((e) => e.id === alertId);
  if (!found) return existing;
  const next = existing.map((e) =>
    e.id === alertId
      ? {
          ...e,
          resolution,
          resolvedBy,
          resolvedAt,
        }
      : e
  );
  savePatientAlarmHistory(patientId, next);
  return next;
}

/** Merge local patient alarm history (including grace-period stops & local Stage 2/3 logs) with `/api/alerts`. */
export function mergeAlarmHistoryWithServerAlerts(
  localEntries: readonly PatientAlarmHistoryEntry[],
  serverAlerts: readonly PulseAlertRecord[],
  patientId: string
): PatientAlarmHistoryEntry[] {
  const map = new Map<string, PatientAlarmHistoryEntry>();
  for (const item of localEntries) {
    if (item.patientId === patientId) {
      map.set(item.id, item);
    }
  }
  for (const alert of serverAlerts) {
    if (alert.patientId !== patientId) continue;
    const prev = map.get(alert.alertId);
    const serverResolution: AlarmResolutionStatus =
      alert.status === "ACKNOWLEDGED"
        ? resolveActorToStatus(alert.acknowledgedBy ?? "Doctor", false)
        : "ACTIVE";

    if (prev) {
      const keepLocalResolution =
        prev.resolution !== "ACTIVE" && serverResolution === "ACTIVE";
      map.set(alert.alertId, {
        ...prev,
        triggerReason: alert.triggerReason || prev.triggerReason,
        resolution: keepLocalResolution ? prev.resolution : serverResolution,
        resolvedAt: keepLocalResolution
          ? prev.resolvedAt
          : (alert.acknowledgedAt ?? prev.resolvedAt),
        resolvedBy: keepLocalResolution
          ? prev.resolvedBy
          : (alert.acknowledgedBy ?? prev.resolvedBy),
        escalationLog: mergeEscalationLogs(
          prev.escalationLog,
          alert.escalationLog
        ),
      });
    } else {
      map.set(alert.alertId, {
        id: alert.alertId,
        patientId: alert.patientId,
        triggerReason: alert.triggerReason,
        createdAt: alert.createdAt,
        resolvedAt: alert.acknowledgedAt,
        resolution: serverResolution,
        resolvedBy: alert.acknowledgedBy,
        isSimulated: alert.isSimulated,
        escalationLog: alert.escalationLog,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}
