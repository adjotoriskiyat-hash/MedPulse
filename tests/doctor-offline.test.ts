import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { createDemoPatient, DEMO_PATIENT_ID, DEMO_TUNDE_ID } from "@/lib/demo-patient";
import {
  getDoctorTabVisibility,
  loadDoctorOfflineSnapshot,
  mergeDoctorAlerts,
  resolveActiveDoctorPatientId,
} from "@/lib/doctor-offline";
import type { AuditEventRecord, PulseAlertRecord, VitalReading } from "@/lib/types";

describe("Doctor Dashboard tab isolation and offline Dexie fallback", () => {
  it("strictly isolates Overview, Alerts, and Activity tab visibility", () => {
    expect(getDoctorTabVisibility("overview")).toEqual({
      showOverview: true,
      showAlertsQueue: false,
      showActivity: false,
    });
    expect(getDoctorTabVisibility("alerts")).toEqual({
      showOverview: false,
      showAlertsQueue: true,
      showActivity: false,
    });
    expect(getDoctorTabVisibility("activity")).toEqual({
      showOverview: false,
      showAlertsQueue: false,
      showActivity: true,
    });

    const clientSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "doctor", "DoctorDashboardClient.tsx"),
      "utf8"
    );
    expect(clientSrc).toContain("visibility.showOverview");
    expect(clientSrc).toContain("visibility.showAlertsQueue");
    expect(clientSrc).toContain("visibility.showActivity");
    expect(clientSrc).not.toContain('section === "overview" || section === "alerts"');
    expect(clientSrc).not.toContain('section === "overview" || section === "activity"');
  });

  it("loads simulated vitals, reconstructed local alarms, and audits from local Dexie offline", async () => {
    const demo = createDemoPatient();
    const vitals: VitalReading[] = [
      {
        clientEventId: "evt-2",
        patientId: DEMO_PATIENT_ID,
        pulseBpm: 138,
        spo2Pct: 86,
        systolicBp: 132,
        diastolicBp: 84,
        deviceTimestamp: "2026-12-17T10:02:00.000Z",
        isSimulated: true,
        simulationSessionId: "sim-offline-1",
        syncStatus: "Queued",
      },
      {
        clientEventId: "evt-1",
        patientId: DEMO_PATIENT_ID,
        pulseBpm: 72,
        spo2Pct: 98,
        systolicBp: 118,
        diastolicBp: 76,
        deviceTimestamp: "2026-12-17T10:01:00.000Z",
        isSimulated: true,
        simulationSessionId: "sim-offline-1",
        syncStatus: "Queued",
      },
    ];
    const audits: AuditEventRecord[] = [
      {
        id: "audit-1",
        patientId: DEMO_PATIENT_ID,
        eventType: "CLINICIAN_OVERRIDE",
        medicationQueried: "Ibuprofen",
        matchedRuleIds: ["CONDITION_NSAID_ASTHMA"],
        clinicianName: "Dr. Ada",
        clinicianRole: "Physician",
        overrideReason: "Supervised inpatient dose",
        createdAt: "2026-12-17T10:00:00.000Z",
      },
    ];

    const snap = await loadDoctorOfflineSnapshot(DEMO_PATIENT_ID, {
      getRecentVitals: async () => vitals,
      getLocalAudits: async () => audits,
      getPatient: async () => demo,
      getLatestPatient: async () => demo,
      loadPersistedAlarm: () => ({
        patientId: DEMO_PATIENT_ID,
        phase: "ESCALATED",
        preset: "ASTHMA_CRISIS",
        reason: "Low SpO2 (86% < 92%)",
        graceEndsAt: Date.now() - 5000,
        activeAlertId: "alert-offline-1",
        simulationSessionId: "sim-offline-1",
        latestVital: vitals[0],
        savedAt: Date.now() - 5000,
        syncedToServer: false,
      }),
      loadCachedAlerts: () => [],
    });

    expect(snap.hasLocalData).toBe(true);
    expect(snap.vitals.map((v) => v.clientEventId)).toEqual(["evt-1", "evt-2"]);
    expect(snap.alerts).toHaveLength(1);
    expect(snap.alerts[0].alertId).toBe("alert-offline-1");
    expect(snap.alerts[0].status).toBe("ACTIVE");
    expect(snap.auditEvents).toHaveLength(1);
  });

  it("loads the active non-Adaora profile (e.g. Tunde or custom) even when Adaora also has local Dexie vitals", async () => {
    const adaoraVital: VitalReading = {
      clientEventId: "evt-adaora-old",
      patientId: DEMO_PATIENT_ID,
      pulseBpm: 72,
      spo2Pct: 98,
      systolicBp: 118,
      diastolicBp: 76,
      deviceTimestamp: "2026-12-17T09:00:00.000Z",
      isSimulated: true,
      simulationSessionId: "sim-adaora",
      syncStatus: "Synced",
    };
    const tunde = { ...createDemoPatient(), patientId: DEMO_TUNDE_ID, name: "Tunde" };
    const tundeVital: VitalReading = {
      clientEventId: "evt-tunde-1",
      patientId: DEMO_TUNDE_ID,
      pulseBpm: 94,
      spo2Pct: 97,
      systolicBp: 185,
      diastolicBp: 115,
      deviceTimestamp: "2026-12-17T11:00:00.000Z",
      isSimulated: true,
      simulationSessionId: "sim-tunde",
      syncStatus: "Queued",
    };

    const resolvedId = await resolveActiveDoctorPatientId(undefined, {
      getLatestPatient: async () => tunde,
      loadPersistedAlarm: () => null,
    });
    expect(resolvedId).toBe(DEMO_TUNDE_ID);

    const snap = await loadDoctorOfflineSnapshot(undefined, {
      getRecentVitals: async (id) =>
        id === DEMO_TUNDE_ID ? [tundeVital] : [adaoraVital],
      getLocalAudits: async () => [],
      getPatient: async () => tunde,
      getLatestPatient: async () => tunde,
      loadPersistedAlarm: () => null,
      loadCachedAlerts: () => [],
    });

    expect(snap.patientId).toBe(DEMO_TUNDE_ID);
    expect(snap.vitals).toHaveLength(1);
    expect(snap.vitals[0].patientId).toBe(DEMO_TUNDE_ID);
  });

  it("does not resurrect an offline-acknowledged alert on reload while still offline", async () => {
    const demo = createDemoPatient();
    const ackedAlert: PulseAlertRecord = {
      alertId: "alert-offline-ack",
      patientId: DEMO_PATIENT_ID,
      patientName: demo.name,
      status: "ACKNOWLEDGED",
      triggerReason: "Low SpO2",
      consecutiveAbnormalCount: 3,
      latestVital: {
        pulseBpm: 138,
        spo2Pct: 86,
        systolicBp: 130,
        diastolicBp: 80,
        deviceTimestamp: "2026-12-17T10:00:00.000Z",
      },
      smartActionPlan: demo.smartActionPlan,
      isSimulated: true,
      simulationSessionId: "sim-ack-reload",
      createdAt: "2026-12-17T10:00:00.000Z",
      acknowledgedAt: "2026-12-17T10:01:00.000Z",
      acknowledgedBy: "Clinician / Family Responder",
    };

    // After offline acknowledge, persisted alarm is cleared and cached alerts holds ACKNOWLEDGED
    const snap = await loadDoctorOfflineSnapshot(DEMO_PATIENT_ID, {
      getRecentVitals: async () => [],
      getLocalAudits: async () => [],
      getPatient: async () => demo,
      getLatestPatient: async () => demo,
      loadPersistedAlarm: () => null,
      loadCachedAlerts: () => [ackedAlert],
    });

    expect(snap.alerts).toHaveLength(1);
    expect(snap.alerts[0].status).toBe("ACKNOWLEDGED");

    // Verify useDoctorData skips /api/alerts/.../ack fetch when offline
    const hookSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "hooks", "useDoctorData.ts"),
      "utf8"
    );
    expect(hookSrc).toContain('typeof navigator !== "undefined" && !navigator.onLine');
  });

  it("preserves acknowledged alert status when merging stale active alerts", () => {
    const base: PulseAlertRecord = {
      alertId: "a-1",
      patientId: DEMO_PATIENT_ID,
      patientName: "Adaora Okafor",
      status: "ACKNOWLEDGED",
      triggerReason: "Low SpO2",
      consecutiveAbnormalCount: 3,
      latestVital: {
        pulseBpm: 138,
        spo2Pct: 86,
        systolicBp: 130,
        diastolicBp: 80,
        deviceTimestamp: "2026-12-17T10:00:00.000Z",
      },
      smartActionPlan: createDemoPatient().smartActionPlan,
      isSimulated: true,
      simulationSessionId: "sim-1",
      createdAt: "2026-12-17T10:00:00.000Z",
      acknowledgedAt: "2026-12-17T10:01:00.000Z",
      acknowledgedBy: "Clinician",
    };

    const merged = mergeDoctorAlerts([base], [{ ...base, status: "ACTIVE" }]);
    expect(merged).toHaveLength(1);
    expect(merged[0].status).toBe("ACKNOWLEDGED");
  });
});
