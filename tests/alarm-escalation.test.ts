import { beforeEach, describe, expect, it } from "vitest";
import { GET as listAlertsRoute, POST as createAlertRoute } from "@/app/api/alerts/route";
import {
  advanceToStage3CallEscalation,
  buildEmergencySmsBody,
  buildSmsHref,
  buildTelHref,
  createStage2EscalationLog,
  formatResolutionLabel,
  getEscalationTrailChips,
  mergeAlarmHistoryWithServerAlerts,
  resolveActorToStatus,
  STAGE_3_CALL_COUNTDOWN_SECONDS,
} from "@/lib/alarm-escalation";
import { createDemoPatient, DEMO_PATIENT_ID } from "@/lib/demo-patient";
import { resetMemoryStore } from "@/lib/repositories/memory-state";
import type { PatientAlarmHistoryEntry, PulseAlertRecord } from "@/lib/types";

describe("3-Stage Alarm Escalation Ladder & Patient Alarm History", () => {
  beforeEach(() => {
    delete process.env.MONGODB_URI;
    resetMemoryStore();
  });

  it("transitions Stage 1 -> Stage 2 (SMS to all contacts + 10s countdown) -> Stage 3 (Auto-Call)", () => {
    const patient = createDemoPatient();
    const now = 1_700_000_000_000;
    const vital = {
      pulseBpm: 139,
      spo2Pct: 87,
      systolicBp: 132,
      diastolicBp: 84,
    };

    const stage2 = createStage2EscalationLog(
      patient.name,
      "Low SpO2 (87%) · Severe Tachycardia (139 BPM)",
      patient.emergencyContacts,
      vital,
      now
    );

    expect(stage2.mode).toBe("simulated");
    expect(stage2.doctorEscalatedAt).toBe(new Date(now).toISOString());
    expect(stage2.smsDispatchedAt).toBe(new Date(now).toISOString());
    expect(stage2.smsRecipients).toHaveLength(patient.emergencyContacts.length);
    expect(stage2.smsMessage).toContain(patient.name);
    expect(stage2.smsMessage).toContain("SpO2 87%");
    expect(stage2.smsMessage).toContain("139 BPM");
    expect(stage2.callCountdownEndsAt).toBe(
      now + STAGE_3_CALL_COUNTDOWN_SECONDS * 1000
    );
    expect(stage2.callEscalatedAt).toBeNull();
    expect(stage2.callRecipients).toHaveLength(0);

    // Stage 3 triggers after 10s unanswered
    const stage3 = advanceToStage3CallEscalation(
      stage2,
      patient.emergencyContacts,
      now + 10_000
    );

    expect(stage3.mode).toBe("simulated");
    expect(stage3.smsDispatchedAt).toBe(stage2.smsDispatchedAt);
    expect(stage3.callCountdownEndsAt).toBeNull();
    expect(stage3.callEscalatedAt).toBe(new Date(now + 10_000).toISOString());
    expect(stage3.callRecipients).toHaveLength(patient.emergencyContacts.length);

    // Bystander 1-tap tel:/sms: hrefs format cleanly
    const contact = patient.emergencyContacts[0];
    expect(buildTelHref(contact.phone)).toMatch(/^tel:\+?\d+$/);
    const smsHref = buildSmsHref(
      contact.phone,
      buildEmergencySmsBody(patient.name, "Low SpO2 (87%)", vital)
    );
    expect(smsHref).toContain("sms:");
    expect(smsHref).toContain("?body=");
  });

  it("persists Stage 2 and Stage 3 escalationLog updates through /api/alerts", async () => {
    const patient = createDemoPatient();
    const vital = {
      pulseBpm: 140,
      spo2Pct: 86,
      systolicBp: 130,
      diastolicBp: 82,
      deviceTimestamp: new Date().toISOString(),
    };
    const stage2 = createStage2EscalationLog(
      patient.name,
      "Low SpO2 (86%)",
      patient.emergencyContacts,
      vital
    );

    const postStage2 = await createAlertRoute(
      new Request("http://localhost/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertId: "alert-stage-3-sync",
          patientId: patient.patientId,
          patientName: patient.name,
          triggerReason: "Low SpO2 (86%)",
          consecutiveAbnormalCount: 3,
          latestVital: vital,
          smartActionPlan: patient.smartActionPlan,
          isSimulated: true,
          simulationSessionId: "sim-stage-3",
          escalationLog: stage2,
        }),
      })
    );
    expect(postStage2.status).toBe(201);

    const stage3 = advanceToStage3CallEscalation(stage2, patient.emergencyContacts);
    const postStage3 = await createAlertRoute(
      new Request("http://localhost/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertId: "alert-stage-3-sync",
          patientId: patient.patientId,
          patientName: patient.name,
          triggerReason: "Low SpO2 (86%)",
          consecutiveAbnormalCount: 3,
          latestVital: vital,
          smartActionPlan: patient.smartActionPlan,
          isSimulated: true,
          simulationSessionId: "sim-stage-3",
          escalationLog: stage3,
        }),
      })
    );
    expect(postStage3.status).toBe(201);

    const listRes = await listAlertsRoute(
      new Request(`http://localhost/api/alerts?simulated=true&patientId=${DEMO_PATIENT_ID}`)
    );
    const body = (await listRes.json()) as { alerts: PulseAlertRecord[] };
    const matching = body.alerts.filter((a) => a.alertId === "alert-stage-3-sync");
    expect(matching).toHaveLength(1);
    expect(matching[0].escalationLog?.smsDispatchedAt).toBeTruthy();
    expect(matching[0].escalationLog?.callEscalatedAt).toBeTruthy();
    expect(matching[0].escalationLog?.callRecipients.length).toBe(
      patient.emergencyContacts.length
    );
  });

  it("builds escalation trails and merges local grace-period + Stage 3 history with server alerts", () => {
    const patient = createDemoPatient();
    const stage3 = advanceToStage3CallEscalation(
      createStage2EscalationLog(
        patient.name,
        "Low SpO2 (87%)",
        patient.emergencyContacts
      ),
      patient.emergencyContacts
    );

    const graceEntry: PatientAlarmHistoryEntry = {
      id: "grace-1",
      patientId: DEMO_PATIENT_ID,
      triggerReason: "Hypertensive Spike (185/115)",
      createdAt: "2026-12-17T10:05:00.000Z",
      resolvedAt: "2026-12-17T10:05:08.000Z",
      resolution: "STOPPED_GRACE_PERIOD",
      resolvedBy: "Patient (I'm Okay)",
      isSimulated: true,
    };

    const localStage3Entry: PatientAlarmHistoryEntry = {
      id: "alert-1",
      patientId: DEMO_PATIENT_ID,
      triggerReason: "Low SpO2 (87%)",
      createdAt: "2026-12-17T10:00:00.000Z",
      resolvedAt: null,
      resolution: "ACTIVE",
      resolvedBy: null,
      isSimulated: true,
      escalationLog: stage3,
    };

    const serverAlerts: PulseAlertRecord[] = [
      {
        alertId: "alert-1",
        patientId: DEMO_PATIENT_ID,
        patientName: patient.name,
        status: "ACKNOWLEDGED",
        triggerReason: "Low SpO2 (87%)",
        consecutiveAbnormalCount: 3,
        latestVital: {
          pulseBpm: 139,
          spo2Pct: 87,
          systolicBp: 130,
          diastolicBp: 82,
          deviceTimestamp: "2026-12-17T10:00:00.000Z",
        },
        smartActionPlan: patient.smartActionPlan,
        isSimulated: true,
        simulationSessionId: "sim-merge",
        createdAt: "2026-12-17T10:00:00.000Z",
        acknowledgedAt: "2026-12-17T10:01:00.000Z",
        acknowledgedBy: "Clinician / Family Responder",
      },
    ];

    const merged = mergeAlarmHistoryWithServerAlerts(
      [graceEntry, localStage3Entry],
      serverAlerts,
      DEMO_PATIENT_ID
    );

    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("grace-1");
    expect(getEscalationTrailChips(merged[0])).toEqual([
      "Stopped during Grace Period",
    ]);
    expect(formatResolutionLabel(merged[0].resolution)).toBe("Stopped — I'm Okay");

    // Server ack updates resolution while preserving local Stage 3 escalationLog
    expect(merged[1].id).toBe("alert-1");
    expect(merged[1].resolution).toBe("ACKNOWLEDGED_DOCTOR");
    expect(formatResolutionLabel(merged[1].resolution)).toBe(
      "Acknowledged by Doctor"
    );
    expect(getEscalationTrailChips(merged[1])).toEqual([
      "Escalated to Doctor",
      `SMS Dispatched (${patient.emergencyContacts.length} contacts)`,
      `Call Escalated (${patient.emergencyContacts.length} contacts)`,
    ]);
    expect(resolveActorToStatus("Responder (Help Has Arrived)", false)).toBe(
      "STOPPED_HELP_ARRIVED"
    );
  });

  it("degrades gracefully when a custom profile has 0 emergency contacts and formats tel/sms links cleanly", () => {
    const stage2Zero = createStage2EscalationLog(
      "Custom Patient",
      "Low SpO2 (88%)",
      [],
      { pulseBpm: 132, spo2Pct: 88, systolicBp: 128, diastolicBp: 80 }
    );
    expect(stage2Zero.doctorEscalatedAt).toBeTruthy();
    expect(stage2Zero.smsDispatchedAt).toBeNull();
    expect(stage2Zero.smsRecipients).toHaveLength(0);
    expect(stage2Zero.callCountdownEndsAt).toBeNull();

    const stage3Zero = advanceToStage3CallEscalation(stage2Zero, []);
    expect(stage3Zero.callEscalatedAt).toBeNull();
    expect(stage3Zero.callRecipients).toHaveLength(0);

    const chips = getEscalationTrailChips({
      resolution: "ACTIVE",
      escalationLog: stage2Zero,
    });
    expect(chips).toEqual(["Escalated to Doctor", "No Emergency Contacts Saved"]);
    expect(chips.join(" ")).not.toContain("0 contacts");

    expect(buildTelHref("+234 (803) 555-0199")).toBe("tel:+2348035550199");
    const encodedSms = buildSmsHref("+234 803 555 0199", "Urgent: SpO2 88% & Pulse 132");
    expect(encodedSms).toBe(
      "sms:+2348035550199?body=Urgent%3A%20SpO2%2088%25%20%26%20Pulse%20132"
    );
  });
});
