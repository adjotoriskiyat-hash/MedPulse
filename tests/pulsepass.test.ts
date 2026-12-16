import { beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { GET as listAlertsRoute } from "@/app/api/alerts/route";
import { POST as ackAlertRoute } from "@/app/api/alerts/[id]/ack/route";
import {
  DELETE as deletePatientRoute,
  GET as listPatientsRoute,
  POST as createPatientRoute,
  PUT as updatePatientRoute,
} from "@/app/api/patients/route";
import { POST as syncVitalsRoute } from "@/app/api/vitals/sync/route";
import { POST as auditOverrideRoute } from "@/app/api/audit-events/route";
import {
  buildEscalatedAlertRecord,
  isPersistedAlarmStale,
  MAX_PERSISTED_ALARM_AGE_MS,
  shouldClearStaleLocalAlarm,
  type PersistedAlarmState,
} from "@/lib/alarm-storage";
import {
  buildCustomPatientProfile,
  createDemoPatient,
  createDemoPatientById,
  DEMO_PATIENT_ID,
  DEMO_PATIENT_PIN,
  DEMO_PATIENT_PRESETS,
  DEMO_TUNDE_ID,
  DEMO_ZAINAB_ID,
} from "@/lib/demo-patient";
import {
  mergeCustomProfiles,
  validateAndBuildCustomPatient,
} from "@/lib/patient-client";
import {
  evaluateDrugSafety,
  getIncompatibleDrugsForPatient,
  NO_CONFLICT_DISCLAIMER,
  resolveDrugAlias,
} from "@/lib/drug-rules";
import {
  buildOpenFdaSearchClause,
  cleanFdaText,
  extractReadableExcerpt,
  mergeDrugConflicts,
  screenOpenFdaLabelAgainstPatient,
  selectBestOpenFdaLabel,
  type OpenFdaLabelRecord,
} from "@/lib/openfda-screen";
import {
  createPulseAlert,
  listAuditEvents,
  listPulseAlerts,
} from "@/lib/repositories/audit-alerts-repo";
import {
  createClinicPass,
  getStageOneEmergencyStrip,
  listPassesAndAccessLogs,
  MAX_PIN_ATTEMPTS,
  PASS_TTL_MS,
  revokeClinicPass,
  unlockStageTwoWithPin,
} from "@/lib/repositories/clinic-pass-repo";
import { getMemoryStore, resetMemoryStore } from "@/lib/repositories/memory-state";
import { createOrSeedPatient } from "@/lib/repositories/patients-repo";
import { listPatientVitals, syncVitalsBatch } from "@/lib/repositories/vitals-repo";
import { buildCompactSmsSummary, MAX_SMS_CHARS } from "@/lib/sms-summary";

describe("PulsePass Core Clinical & Safety Guarantees", () => {
  beforeEach(async () => {
    delete process.env.MONGODB_URI;
    resetMemoryStore();
    await createOrSeedPatient(createDemoPatient(), true);
  });

  describe("1. Drug Safety Guard disclaimers & clinician override audit", () => {
    it("detects Penicillin/Amoxicillin, Ibuprofen+Asthma, Beta-blocker+Asthma, and Sulfa conflicts", () => {
      const demo = createDemoPatient();

      const amox = evaluateDrugSafety("Amoxicillin", demo);
      expect(amox.hasConflicts).toBe(true);
      expect(amox.conflicts.some((c) => c.ruleId === "ALLERGY_PENICILLIN_BETA_LACTAM")).toBe(true);

      const ibu = evaluateDrugSafety("Ibuprofen", demo);
      expect(ibu.hasConflicts).toBe(true);
      expect(ibu.conflicts.some((c) => c.ruleId === "ALLERGY_NSAID_IBUPROFEN")).toBe(true);
      expect(ibu.conflicts.some((c) => c.ruleId === "CONDITION_NSAID_ASTHMA")).toBe(true);

      const betaBlocker = evaluateDrugSafety("Propranolol", demo);
      expect(betaBlocker.hasConflicts).toBe(true);
      expect(betaBlocker.conflicts.some((c) => c.ruleId === "CONDITION_BETA_BLOCKER_ASTHMA")).toBe(true);

      const sulfaPatient = { ...demo, allergies: ["Sulfa"] };
      const bactrim = evaluateDrugSafety("Bactrim", sulfaPatient);
      expect(bactrim.hasConflicts).toBe(true);
      expect(bactrim.conflicts.some((c) => c.ruleId === "ALLERGY_SULFA")).toBe(true);
    });

    it("never says 'Safe to take' and shows exact required disclaimer when no rule matches", () => {
      const demo = createDemoPatient();
      const result = evaluateDrugSafety("Paracetamol", demo);

      expect(result.hasConflicts).toBe(false);
      expect(result.conflicts).toHaveLength(0);
      expect(result.disclaimer).toBe(
        "No conflict found in the demo rules. This does not confirm that this medication is safe. Verify with a licensed clinician or pharmacist."
      );
      expect(result.disclaimer.toLowerCase()).not.toContain("safe to take");
      expect(NO_CONFLICT_DISCLAIMER.toLowerCase()).not.toContain("safe to take");
    });

    it("requires clinician details and reason and persists Clinician Override AuditEvent", async () => {
      const badReq = new Request("http://localhost/api/audit-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: DEMO_PATIENT_ID,
          medicationQueried: "Amoxicillin",
          clinicianName: "",
          clinicianRole: "",
          overrideReason: "ok",
        }),
      });
      const badRes = await auditOverrideRoute(badReq);
      expect(badRes.status).toBe(400);

      const goodReq = new Request("http://localhost/api/audit-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: DEMO_PATIENT_ID,
          medicationQueried: "Amoxicillin",
          matchedRuleIds: ["ALLERGY_PENICILLIN_BETA_LACTAM"],
          clinicianName: "Dr. Ngozi Eze",
          clinicianRole: "Consultant Physician",
          overrideReason: "Verified mild childhood rash; supervised desensitisation protocol.",
        }),
      });
      const goodRes = await auditOverrideRoute(goodReq);
      expect(goodRes.status).toBe(201);

      const events = await listAuditEvents(DEMO_PATIENT_ID);
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe("CLINICIAN_OVERRIDE");
      expect(events[0].clinicianName).toBe("Dr. Ngozi Eze");
    });

    it("builds a proactive condition/allergy incompatibility watchlist and updates dynamically when conditions change", () => {
      const demo = createDemoPatient();
      const baseWatchlist = getIncompatibleDrugsForPatient(demo);

      expect(
        baseWatchlist.some(
          (g) => g.factorType === "allergy" && g.matchedFactor === "Penicillin"
        )
      ).toBe(true);
      expect(
        baseWatchlist.some(
          (g) => g.factorType === "allergy" && g.matchedFactor === "Ibuprofen"
        )
      ).toBe(true);
      expect(
        baseWatchlist.some(
          (g) =>
            g.factorType === "condition" &&
            g.matchedFactor === "Moderate Persistent Asthma" &&
            g.drugClass.includes("Beta-Blockers")
        )
      ).toBe(true);

      // Adding Peptic Ulcer and Hypertension dynamically expands the watchlist offline
      const updatedPatient = {
        ...demo,
        chronicConditions: [...demo.chronicConditions, "Peptic Ulcer", "Hypertension"],
      };
      const updatedWatchlist = getIncompatibleDrugsForPatient(updatedPatient);
      expect(
        updatedWatchlist.some(
          (g) =>
            g.factorType === "condition" &&
            g.matchedFactor === "Peptic Ulcer" &&
            g.exampleDrugs.includes("Diclofenac")
        )
      ).toBe(true);
      expect(
        updatedWatchlist.some(
          (g) =>
            g.factorType === "condition" &&
            g.matchedFactor === "Hypertension" &&
            g.exampleDrugs.includes("Pseudoephedrine")
        )
      ).toBe(true);
    });

    it("resolves UK/Nigerian drug aliases and triggers accurate conflicts for Augmentin, Cataflam/Diclofenac, Aspirin, and Atenolol", () => {
      expect(resolveDrugAlias("Paracetamol").resolved).toBe("acetaminophen");
      expect(resolveDrugAlias("Panadol").resolved).toBe("acetaminophen");
      expect(resolveDrugAlias("Salbutamol").resolved).toBe("albuterol");
      expect(resolveDrugAlias("Ventolin").resolved).toBe("albuterol");
      expect(resolveDrugAlias("Augmentin").resolved).toBe("amoxicillin clavulanate");
      expect(resolveDrugAlias("Cataflam").resolved).toBe("diclofenac");
      expect(resolveDrugAlias("Flagyl").resolved).toBe("metronidazole");

      const demo = createDemoPatient();

      const augmentin = evaluateDrugSafety("Augmentin", demo);
      expect(augmentin.hasConflicts).toBe(true);
      expect(
        augmentin.conflicts.some((c) => c.ruleId === "ALLERGY_PENICILLIN_BETA_LACTAM")
      ).toBe(true);

      const cataflam = evaluateDrugSafety("Cataflam", demo);
      expect(cataflam.hasConflicts).toBe(true);
      expect(
        cataflam.conflicts.some((c) => c.ruleId === "CONDITION_NSAID_ASTHMA")
      ).toBe(true);

      const aspirin = evaluateDrugSafety("Aspirin", demo);
      expect(aspirin.hasConflicts).toBe(true);
      expect(
        aspirin.conflicts.some((c) => c.ruleId === "CONDITION_NSAID_ASTHMA")
      ).toBe(true);

      const atenolol = evaluateDrugSafety("Atenolol", demo);
      expect(atenolol.hasConflicts).toBe(true);
      expect(
        atenolol.conflicts.some((c) => c.ruleId === "CONDITION_BETA_BLOCKER_ASTHMA")
      ).toBe(true);
    });

    it("actively screens OpenFDA label contraindications/warnings for unlisted drugs and enforces disclaimer when no match exists", () => {
      const demo = createDemoPatient();
      // Unlisted drug not hardcoded in local rules, but its FDA label contraindicates asthma/bronchospasm
      const localCheck = evaluateDrugSafety("Zanamivir", demo);
      expect(localCheck.hasConflicts).toBe(false);
      expect(localCheck.disclaimer).toBe(NO_CONFLICT_DISCLAIMER);

      const mockFdaLabel: OpenFdaLabelRecord = {
        openfda: {
          generic_name: ["ZANAMIVIR"],
          brand_name: ["RELENZA"],
        },
        contraindications: [
          "Contraindicated in patients with underlying airways disease such as asthma or COPD due to risk of serious bronchospasm.",
        ],
        warnings: [
          "Fatal bronchospasm has been reported in asthmatic patients receiving inhaled zanamivir.",
        ],
      };

      const fdaConflicts = screenOpenFdaLabelAgainstPatient(
        mockFdaLabel,
        "Zanamivir",
        demo
      );
      expect(fdaConflicts.length).toBeGreaterThan(0);
      expect(fdaConflicts[0].origin).toBe("openfda");
      expect(fdaConflicts[0].severity).toBe("HIGH");
      expect(fdaConflicts[0].matchedFactor).toBe("Moderate Persistent Asthma");
      expect(fdaConflicts[0].sourceLabel).toBe(
        "OpenFDA Drug Label — Contraindications"
      );
      expect(fdaConflicts[0].excerpt?.toLowerCase()).toContain("asthma");

      const merged = mergeDrugConflicts(localCheck.conflicts, fdaConflicts);
      expect(merged.length).toBeGreaterThan(0);

      // Clean FDA label with no patient condition/allergy overlap returns 0 conflicts & preserves disclaimer
      const cleanLabel: OpenFdaLabelRecord = {
        openfda: { generic_name: ["LORATADINE"] },
        warnings: ["Ask a doctor before use if you have liver or kidney disease."],
      };
      const cleanFdaConflicts = screenOpenFdaLabelAgainstPatient(
        cleanLabel,
        "Loratadine",
        demo
      );
      expect(cleanFdaConflicts).toHaveLength(0);
      expect(evaluateDrugSafety("Loratadine", demo).disclaimer).toBe(
        NO_CONFLICT_DISCLAIMER
      );
    });

    it("prevents false positives on Salbutamol/Albuterol (indicated for asthma & active reliever) and cleans messy FDA excerpts", () => {
      const demo = createDemoPatient();

      // Realistic Albuterol HFA label mirroring live OpenFDA structure
      const albuterolLabel: OpenFdaLabelRecord = {
        openfda: {
          generic_name: ["ALBUTEROL SULFATE"],
          brand_name: ["Albuterol Sulfate HFA"],
          route: ["RESPIRATORY (INHALATION)"],
          product_type: ["HUMAN PRESCRIPTION DRUG"],
        },
        indications_and_usage: [
          "1 INDICATIONS AND USAGE Albuterol Sulfate HFA is a beta 2-adrenergic agonist indicated for: Treatment or prevention of bronchospasm in adult and pediatric patients with reversible obstructive airway disease.",
        ],
        contraindications: [
          "4 CONTRAINDICATIONS Albuterol Sulfate HFA is contraindicated in patients with a history of hypersensitivity to any of the ingredients [ see Warnings and Precautions ( 5.6 ) ] .",
        ],
        warnings_and_cautions: [
          "5 WARNINGS AND PRECAUTIONS Life-threatening paradoxical bronchospasm may occur. Need for more doses of Albuterol Sulfate HFA than usual may be a sign of deterioration of asthma and requires reevaluation of treatment.",
        ],
        drug_interactions: [
          "7 DRUG INTERACTIONS Beta-blockers may also produce severe bronchospasm in patients with asthma. Therefore, patients with asthma should not normally be treated with beta-blockers.",
        ],
      };

      const salbutamolLocal = evaluateDrugSafety("Salbutamol", demo);
      const salbutamolFda = screenOpenFdaLabelAgainstPatient(
        albuterolLabel,
        "Salbutamol",
        demo
      );
      expect(salbutamolLocal.hasConflicts).toBe(false);
      expect(salbutamolFda).toHaveLength(0);
      expect(salbutamolLocal.disclaimer).toBe(NO_CONFLICT_DISCLAIMER);

      // Omeprazole contraindications referencing H. pylori combination inserts or generic hypersensitivity symptoms must not false-positive
      const omeprazoleLabel: OpenFdaLabelRecord = {
        openfda: {
          generic_name: ["OMEPRAZOLE"],
          pharm_class_epc: ["Proton Pump Inhibitor [EPC]"],
        },
        contraindications: [
          "4 CONTRAINDICATIONS For information about contraindications of antibacterial agents (clarithromycin and amoxicillin) indicated in combination with omeprazole, refer to the CONTRAINDICATIONS section of their package inserts. Hypersensitivity reactions may include anaphylaxis, anaphylactic shock, angioedema, bronchospasm, acute tubulointerstitial nephritis, and urticaria.",
        ],
        warnings_and_cautions: [
          "5 WARNINGS AND PRECAUTIONS For information on warnings and precautions for clarithromycin or amoxicillin, consult the Warnings and Precautions sections of their corresponding prescribing information.",
        ],
      };
      expect(
        screenOpenFdaLabelAgainstPatient(omeprazoleLabel, "omeprazole", demo)
      ).toHaveLength(0);

      // Multi-word OpenFDA search clause uses per-field AND tokens; label selector avoids unrelated combos
      const multiClause = buildOpenFdaSearchClause("amoxicillin clavulanate");
      expect(multiClause).toContain('openfda.generic_name:%22amoxicillin%22+AND+openfda.generic_name:%22clavulanate%22');

      const pickedAcetaminophen = selectBestOpenFdaLabel(
        [
          {
            openfda: {
              generic_name: ["ACETAMINOPHEN, DEXTROMETHORPHAN HBR, PHENYLEPHRINE HCL"],
              product_type: ["HUMAN PRESCRIPTION DRUG"],
            },
            contraindications: ["Combo contraindication"],
          },
          {
            openfda: {
              generic_name: ["ACETAMINOPHEN"],
              product_type: ["HUMAN OTC DRUG"],
            },
          },
        ],
        "acetaminophen"
      );
      expect(pickedAcetaminophen?.openfda?.generic_name?.[0]).toBe("ACETAMINOPHEN");

      // Excerpt cleaner strips FDA cross-references, normalises Unicode hyphens, and avoids mid-word slicing
      const cleaned = cleanFdaText(
        "4 CONTRAINDICATIONS History of hypersensitivity to amoxicillin or other beta\u2011lactam drugs [ see Warnings and Precautions ( 5.7, 5.9 ) ] ."
      );
      expect(cleaned).not.toContain("4 CONTRAINDICATIONS");
      expect(cleaned).not.toContain("5.7");
      expect(cleaned).toContain("beta-lactam");

      const excerpt = extractReadableExcerpt(cleaned, cleaned.indexOf("beta-lactam"), 11);
      expect(excerpt.startsWith("History")).toBe(true);
      expect(excerpt).toContain("beta-lactam");
    });

    it("persists Clinician Override AuditEvent for OpenFDA-only conflicts", async () => {
      const openFdaOverrideReq = new Request("http://localhost/api/audit-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: DEMO_PATIENT_ID,
          medicationQueried: "Zanamivir",
          matchedRuleIds: ["OPENFDA_CONTRAINDICATIONS_ASTHMA"],
          clinicianName: "Dr. Tunde Balogun",
          clinicianRole: "Emergency Physician",
          overrideReason: "Specialist respiratory review completed; alternative antiviral unavailable.",
        }),
      });
      const res = await auditOverrideRoute(openFdaOverrideReq);
      expect(res.status).toBe(201);

      const events = await listAuditEvents(DEMO_PATIENT_ID);
      expect(events.some((e) => e.matchedRuleIds.includes("OPENFDA_CONTRAINDICATIONS_ASTHMA"))).toBe(true);
    });
  });

  describe("2. Protected QR Clinic Pass expiry, revocation, PIN rate limiting, zero-PHI & SMS", () => {
    it("embeds zero PHI in token/URL, stores only hashed token, enforces Stage 1 & Stage 2, and logs access", async () => {
      const { pass, token } = await createClinicPass(DEMO_PATIENT_ID);
      const qrUrl = `https://pulsepass.local/pass/${token}`;

      // Zero PHI check on generated QR URL
      expect(qrUrl.toLowerCase()).not.toContain("adaora");
      expect(qrUrl.toLowerCase()).not.toContain("okafor");
      expect(qrUrl.toLowerCase()).not.toContain("penicillin");
      expect(qrUrl.toLowerCase()).not.toContain("asthma");
      expect(qrUrl).not.toContain("O+");

      // Stored pass has SHA-256 hash, never raw token
      const storedDoc = getMemoryStore().passesById.get(pass.passId);
      expect(storedDoc).toBeDefined();
      expect(storedDoc!.tokenHash).not.toBe(token);
      expect(storedDoc!.tokenHash).toHaveLength(64);

      // Stage 1 returns ONLY blood group, allergies, and Smart Action Plan
      const stage1 = await getStageOneEmergencyStrip(token);
      expect(stage1.ok).toBe(true);
      if (stage1.ok) {
        expect(stage1.data.bloodGroup).toBe("O+");
        expect(stage1.data.allergies).toEqual(["Penicillin", "Ibuprofen"]);
        expect(stage1.data.smartActionPlan.title).toContain("Asthma");
        expect("medications" in stage1.data).toBe(false);
        expect("patientName" in stage1.data).toBe(false);
      }

      // Stage 2 unlocks with correct PIN
      const unlockOk = await unlockStageTwoWithPin(token, DEMO_PATIENT_PIN);
      expect(unlockOk.ok).toBe(true);
      if (unlockOk.ok) {
        expect(unlockOk.data.patientName).toBe("Adaora Okafor");
        expect(unlockOk.data.medications.length).toBeGreaterThan(0);
      }

      // Both Stage 1 view and Stage 2 unlock appear in Access Log
      const history = await listPassesAndAccessLogs(DEMO_PATIENT_ID);
      expect(history.accessLogs.map((l) => l.stage)).toContain("EMERGENCY_STRIP");
      expect(history.accessLogs.map((l) => l.stage)).toContain("PIN_UNLOCK");
    });

    it("enforces 15-minute expiry, immediate revocation, and PIN rate limiting", async () => {
      const { pass, token } = await createClinicPass(DEMO_PATIENT_ID);

      // Expired after 15 minutes
      const expiredCheck = await getStageOneEmergencyStrip(
        token,
        Date.now() + PASS_TTL_MS + 1000
      );
      expect(expiredCheck.ok).toBe(false);
      if (!expiredCheck.ok) {
        expect(expiredCheck.status).toBe(410);
      }

      // Rate-limited after 5 failed PIN attempts
      for (let i = 1; i < MAX_PIN_ATTEMPTS; i += 1) {
        const fail = await unlockStageTwoWithPin(token, "0000");
        expect(fail.ok).toBe(false);
        if (!fail.ok) expect(fail.status).toBe(401);
      }
      const locked = await unlockStageTwoWithPin(token, "0000");
      expect(locked.ok).toBe(false);
      if (!locked.ok) expect(locked.status).toBe(429);

      // Revocation immediately invalidates the pass
      const revoked = await revokeClinicPass(pass.passId);
      expect(revoked.ok).toBe(true);
      const afterRevoke = await getStageOneEmergencyStrip(token);
      expect(afterRevoke.ok).toBe(false);
      if (!afterRevoke.ok) expect(afterRevoke.status).toBe(410);
    });

    it("compresses manual SMS summary strictly under 160 characters", () => {
      const demo = createDemoPatient();
      const summary = buildCompactSmsSummary(demo);
      expect(summary.length).toBeLessThanOrEqual(MAX_SMS_CHARS);
      expect(summary).toContain("O+");
      expect(summary).toContain("Penicillin");
    });
  });

  describe("3. Idempotent clientEventId deduplication", () => {
    it("never creates duplicates when the same vitals batch is replayed multiple times", async () => {
      const batch = [
        {
          clientEventId: "11111111-1111-4111-8111-111111111111",
          patientId: DEMO_PATIENT_ID,
          pulseBpm: 138,
          spo2Pct: 86,
          systolicBp: 132,
          diastolicBp: 84,
          deviceTimestamp: new Date().toISOString(),
          isSimulated: true,
          simulationSessionId: "sim-dedup-test",
        },
        {
          clientEventId: "22222222-2222-4222-8222-222222222222",
          patientId: DEMO_PATIENT_ID,
          pulseBpm: 140,
          spo2Pct: 85,
          systolicBp: 134,
          diastolicBp: 86,
          deviceTimestamp: new Date().toISOString(),
          isSimulated: true,
          simulationSessionId: "sim-dedup-test",
        },
      ];

      const req1 = new Request("http://localhost/api/vitals/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readings: batch }),
      });
      const res1 = await syncVitalsRoute(req1);
      expect(res1.status).toBe(200);
      const body1 = (await res1.json()) as {
        insertedCount: number;
        deduplicatedCount: number;
      };
      expect(body1.insertedCount).toBe(2);
      expect(body1.deduplicatedCount).toBe(0);

      // Retry exact same batch twice
      const req2 = new Request("http://localhost/api/vitals/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readings: batch }),
      });
      const res2 = await syncVitalsRoute(req2);
      const body2 = (await res2.json()) as {
        insertedCount: number;
        deduplicatedCount: number;
      };
      expect(body2.insertedCount).toBe(0);
      expect(body2.deduplicatedCount).toBe(2);

      const stored = await listPatientVitals(DEMO_PATIENT_ID, { isSimulated: true });
      expect(stored.vitals).toHaveLength(2);
    });
  });

  describe("4. HTTP 409 Optimistic Concurrency Profile Version Conflict", () => {
    it("returns HTTP 409 with both serverPatient and clientPatient instead of overwriting", async () => {
      const demo = createDemoPatient();

      // First edit advances version from 1 -> 2
      const firstReq = new Request("http://localhost/api/patients", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...demo,
          allergies: ["Penicillin", "Ibuprofen", "Latex"],
          version: 1,
        }),
      });
      const firstRes = await updatePatientRoute(firstReq);
      expect(firstRes.status).toBe(200);
      const firstData = (await firstRes.json()) as { patient: { version: number } };
      expect(firstData.patient.version).toBe(2);

      // Stale edit still sending version: 1 must trigger HTTP 409
      const staleReq = new Request("http://localhost/api/patients", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...demo,
          allergies: ["Penicillin", "Sulfa"],
          version: 1,
        }),
      });
      const staleRes = await updatePatientRoute(staleReq);
      expect(staleRes.status).toBe(409);

      const conflictBody = (await staleRes.json()) as {
        error: string;
        serverPatient: { version: number; allergies: string[] };
        clientPatient: { version: number; allergies: string[] };
      };
      expect(conflictBody.error).toBe("VERSION_CONFLICT");
      expect(conflictBody.serverPatient.version).toBe(2);
      expect(conflictBody.serverPatient.allergies).toContain("Latex");
      expect(conflictBody.clientPatient.version).toBe(1);
      expect(conflictBody.clientPatient.allergies).toContain("Sulfa");
    });
  });

  describe("5. Strict isSimulated isolation from real clinical history", () => {
    it("keeps simulated vitals and simulated alerts strictly isolated from real clinical records", async () => {
      await syncVitalsBatch([
        {
          clientEventId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          patientId: DEMO_PATIENT_ID,
          pulseBpm: 74,
          spo2Pct: 99,
          systolicBp: 116,
          diastolicBp: 74,
          deviceTimestamp: new Date().toISOString(),
          isSimulated: false,
        },
        {
          clientEventId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          patientId: DEMO_PATIENT_ID,
          pulseBpm: 142,
          spo2Pct: 85,
          systolicBp: 136,
          diastolicBp: 86,
          deviceTimestamp: new Date().toISOString(),
          isSimulated: true,
          simulationSessionId: "sim-isolation-session",
        },
      ]);

      const clinicalVitals = await listPatientVitals(DEMO_PATIENT_ID, {
        isSimulated: false,
      });
      expect(clinicalVitals.vitals).toHaveLength(1);
      expect(clinicalVitals.vitals[0].isSimulated).toBe(false);
      expect(clinicalVitals.vitals[0].spo2Pct).toBe(99);

      const simVitals = await listPatientVitals(DEMO_PATIENT_ID, {
        isSimulated: true,
      });
      expect(simVitals.vitals).toHaveLength(1);
      expect(simVitals.vitals[0].isSimulated).toBe(true);
      expect(simVitals.vitals[0].simulationSessionId).toBe("sim-isolation-session");

      // Clinic Pass Stage 2 unlock must exclude simulated vitals
      const { token } = await createClinicPass(DEMO_PATIENT_ID);
      const unlocked = await unlockStageTwoWithPin(token, DEMO_PATIENT_PIN);
      expect(unlocked.ok).toBe(true);
      if (unlocked.ok) {
        expect(unlocked.data.vitalsHistory).toHaveLength(1);
        expect(unlocked.data.vitalsHistory.every((v) => !v.isSimulated)).toBe(true);
      }

      // Simulated alerts must never appear in non-simulated alert queries
      const demo = createDemoPatient();
      await createPulseAlert({
        patientId: DEMO_PATIENT_ID,
        patientName: demo.name,
        triggerReason: "Simulated Asthma Crisis",
        consecutiveAbnormalCount: 3,
        latestVital: {
          pulseBpm: 138,
          spo2Pct: 86,
          systolicBp: 130,
          diastolicBp: 82,
          deviceTimestamp: new Date().toISOString(),
        },
        smartActionPlan: demo.smartActionPlan,
        isSimulated: true,
        simulationSessionId: "sim-isolation-session",
      });

      const realAlerts = await listPulseAlerts({ isSimulated: false });
      expect(realAlerts.alerts).toHaveLength(0);

      const simAlerts = await listPulseAlerts({ isSimulated: true });
      expect(simAlerts.alerts).toHaveLength(1);
      expect(simAlerts.alerts[0].isSimulated).toBe(true);
    });
  });

  describe("6. Cross-device alert acknowledgement, Stage 2 record completeness, and offline SW guards", () => {
    it("acknowledges an escalated simulated alert so /api/alerts polling sees ACKNOWLEDGED", async () => {
      const demo = createDemoPatient();
      const { alert } = await createPulseAlert({
        alertId: "alert-ack-sync-001",
        patientId: DEMO_PATIENT_ID,
        patientName: demo.name,
        triggerReason: "Low SpO2 (86% < 92%)",
        consecutiveAbnormalCount: 3,
        latestVital: {
          pulseBpm: 138,
          spo2Pct: 86,
          systolicBp: 132,
          diastolicBp: 84,
          deviceTimestamp: new Date().toISOString(),
        },
        smartActionPlan: demo.smartActionPlan,
        isSimulated: true,
        simulationSessionId: "sim-ack-session",
      });

      const ackReq = new Request(`http://localhost/api/alerts/${alert.alertId}/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledgedBy: "Clinician / Family Responder" }),
      });
      const ackRes = await ackAlertRoute(ackReq, {
        params: Promise.resolve({ id: alert.alertId }),
      });
      expect(ackRes.status).toBe(200);

      const pollReq = new Request(
        `http://localhost/api/alerts?simulated=true&patientId=${DEMO_PATIENT_ID}`
      );
      const pollRes = await listAlertsRoute(pollReq);
      expect(pollRes.status).toBe(200);
      const pollData = (await pollRes.json()) as {
        alerts: Array<{ alertId: string; status: string; acknowledgedBy: string | null }>;
        mode: string;
      };
      const matched = pollData.alerts.find((a) => a.alertId === alert.alertId);
      expect(matched?.status).toBe("ACKNOWLEDGED");
      expect(matched?.acknowledgedBy).toBe("Clinician / Family Responder");
      expect(pollData.mode).toBe("memory");
    });

    it("keeps an unacknowledged active alert ACTIVE across repeated polls until explicitly acknowledged", async () => {
      const demo = createDemoPatient();
      const { alert } = await createPulseAlert({
        alertId: "alert-persist-001",
        patientId: DEMO_PATIENT_ID,
        patientName: demo.name,
        triggerReason: "Low SpO2 (86% < 92%) · Severe Tachycardia (138 BPM > 125)",
        consecutiveAbnormalCount: 3,
        latestVital: {
          pulseBpm: 138,
          spo2Pct: 86,
          systolicBp: 132,
          diastolicBp: 84,
          deviceTimestamp: new Date().toISOString(),
        },
        smartActionPlan: demo.smartActionPlan,
        isSimulated: true,
        simulationSessionId: "sim-route-switch-session",
      });

      // Repeated hydration polls before explicit acknowledgement must keep seeing ACTIVE
      for (let i = 0; i < 2; i += 1) {
        const pollRes = await listAlertsRoute(
          new Request(
            `http://localhost/api/alerts?simulated=true&patientId=${DEMO_PATIENT_ID}`
          )
        );
        expect(pollRes.status).toBe(200);
        const pollData = (await pollRes.json()) as {
          alerts: Array<{ alertId: string; status: string }>;
        };
        const activeMatch = pollData.alerts.find((a) => a.alertId === alert.alertId);
        expect(activeMatch?.status).toBe("ACTIVE");
      }

      // Explicit acknowledgement clears the active state cleanly
      const ackRes = await ackAlertRoute(
        new Request(`http://localhost/api/alerts/${alert.alertId}/ack`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acknowledgedBy: "Clinician / Family Responder" }),
        }),
        { params: Promise.resolve({ id: alert.alertId }) }
      );
      expect(ackRes.status).toBe(200);

      const afterAckRes = await listAlertsRoute(
        new Request(
          `http://localhost/api/alerts?simulated=true&patientId=${DEMO_PATIENT_ID}`
        )
      );
      const afterAckData = (await afterAckRes.json()) as {
        alerts: Array<{ alertId: string; status: string }>;
      };
      expect(afterAckData.alerts.some((a) => a.status === "ACTIVE")).toBe(false);
      expect(
        afterAckData.alerts.find((a) => a.alertId === alert.alertId)?.status
      ).toBe("ACKNOWLEDGED");
    });

    it("includes chronic conditions and emergency contacts in Stage 2 unlock payload", async () => {
      const { token } = await createClinicPass(DEMO_PATIENT_ID);
      const unlocked = await unlockStageTwoWithPin(token, DEMO_PATIENT_PIN);
      expect(unlocked.ok).toBe(true);
      if (unlocked.ok) {
        expect(unlocked.data.chronicConditions).toContain("Moderate Persistent Asthma");
        expect(unlocked.data.emergencyContacts.length).toBeGreaterThan(0);
      }
    });

    it("caches /_next/static assets and guards offline fetches in public/sw.js", () => {
      const swSource = fs.readFileSync(
        path.join(process.cwd(), "public", "sw.js"),
        "utf8"
      );
      expect(swSource).toContain("CACHE_ASSETS");
      expect(swSource).toContain("/_next/static/");
      expect(swSource).toContain(".catch(");
    });

    it("clears stale or already-acknowledged persisted alarms while preserving unsynced offline escalations", () => {
      const now = 1_700_000_000_000;
      const baseSaved: PersistedAlarmState = {
        patientId: DEMO_PATIENT_ID,
        phase: "ESCALATED",
        preset: "ASTHMA_CRISIS",
        reason: "Low SpO2 (86% < 92%)",
        graceEndsAt: now - 15_000,
        activeAlertId: "alert-stale-001",
        simulationSessionId: "sim-stale-check",
        latestVital: null,
        savedAt: now - 15_000,
        syncedToServer: true,
      };

      // Fresh persisted alarm is not stale by age; >30m old is stale
      expect(isPersistedAlarmStale(baseSaved, now)).toBe(false);
      expect(
        isPersistedAlarmStale(baseSaved, now + MAX_PERSISTED_ALARM_AGE_MS + 1000)
      ).toBe(true);

      // Server reports ACKNOWLEDGED -> clear local alarm
      expect(
        shouldClearStaleLocalAlarm(
          baseSaved,
          [{ alertId: "alert-stale-001", patientId: DEMO_PATIENT_ID, status: "ACKNOWLEDGED" }],
          now
        )
      ).toBe(true);

      // Synced local alarm missing from server with no active alerts -> clear ghost alarm
      expect(shouldClearStaleLocalAlarm(baseSaved, [], now)).toBe(true);

      // Unsynced offline escalation must NOT be cleared before replay
      expect(
        shouldClearStaleLocalAlarm({ ...baseSaved, syncedToServer: false }, [], now)
      ).toBe(false);

      // Active server alert keeps local alarm active
      expect(
        shouldClearStaleLocalAlarm(
          baseSaved,
          [{ alertId: "alert-stale-001", patientId: DEMO_PATIENT_ID, status: "ACTIVE" }],
          now
        )
      ).toBe(false);

      // Cross-route pre-alert escalation builds an isolated isSimulated: true record
      const demo = createDemoPatient();
      const built = buildEscalatedAlertRecord(
        "alert-cross-route-1",
        demo,
        "Low SpO2 (86% < 92%)",
        {
          clientEventId: "evt-cross-1",
          patientId: demo.patientId,
          pulseBpm: 138,
          spo2Pct: 86,
          systolicBp: 132,
          diastolicBp: 84,
          deviceTimestamp: new Date(now).toISOString(),
          isSimulated: true,
          simulationSessionId: "sim-cross-route",
          syncStatus: "Queued",
        },
        "sim-cross-route"
      );
      expect(built.isSimulated).toBe(true);
      expect(built.status).toBe("ACTIVE");
      expect(built.simulationSessionId).toBe("sim-cross-route");
    });
  });

  describe("7. Demo patient presets, custom patient modal validation & profile-aware watchlists", () => {
    it("exports three complete demo presets with distinct condition/allergy watchlists and drug screening results", async () => {
      expect(DEMO_PATIENT_PRESETS).toHaveLength(3);

      for (const preset of DEMO_PATIENT_PRESETS) {
        const profile = createDemoPatientById(preset.id);
        expect(profile.patientId).toBe(preset.id);
        expect(profile.bloodGroup.length).toBeGreaterThan(0);
        expect(profile.emergencyContacts.length).toBeGreaterThan(0);
        expect(profile.smartActionPlan.immediateSteps.length).toBeGreaterThan(0);
        expect(profile.passPin).toBe(DEMO_PATIENT_PIN);
        expect(preset.clinicPassPin).toBe(DEMO_PATIENT_PIN);
      }

      // Tunde Bakare: Hypertension & Peptic Ulcer + Sulfa allergy
      const tunde = createDemoPatientById(DEMO_TUNDE_ID);
      const tundeWatchlist = getIncompatibleDrugsForPatient(tunde);
      expect(tundeWatchlist.some((g) => g.matchedFactor === "Sulfa")).toBe(true);
      expect(tundeWatchlist.some((g) => g.matchedFactor === "Peptic Ulcer")).toBe(true);
      expect(tundeWatchlist.some((g) => g.matchedFactor === "Hypertension")).toBe(true);
      expect(evaluateDrugSafety("Septrin", tunde).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Sudafed", tunde).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Diclofenac", tunde).hasConflicts).toBe(true);
      // Tunde does not have a Penicillin allergy
      expect(evaluateDrugSafety("Augmentin", tunde).hasConflicts).toBe(false);
      expect(evaluateDrugSafety("Augmentin", tunde).disclaimer).toBe(NO_CONFLICT_DISCLAIMER);

      // Zainab Musa: Type 2 Diabetes & Mild Kidney Impairment + no known drug allergies
      const zainab = createDemoPatientById(DEMO_ZAINAB_ID);
      expect(zainab.allergies).toEqual([]);
      const zainabWatchlist = getIncompatibleDrugsForPatient(zainab);
      expect(
        zainabWatchlist.some((g) => g.matchedFactor === "Mild Kidney Impairment")
      ).toBe(true);
      expect(
        zainabWatchlist.some((g) => g.matchedFactor === "Type 2 Diabetes")
      ).toBe(true);
      expect(evaluateDrugSafety("Ibuprofen", zainab).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Prednisolone", zainab).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Paracetamol", zainab).hasConflicts).toBe(false);
      expect(evaluateDrugSafety("Paracetamol", zainab).disclaimer).toBe(NO_CONFLICT_DISCLAIMER);

      // Presets seed via POST /api/patients and support QR Clinic Pass even with zero allergies
      const seedRes = await createPatientRoute(
        new Request("http://localhost/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ loadDemo: true, presetId: DEMO_ZAINAB_ID }),
        })
      );
      expect(seedRes.status).toBe(201);
      const { token } = await createClinicPass(DEMO_ZAINAB_ID);
      const stage1 = await getStageOneEmergencyStrip(token);
      expect(stage1.ok).toBe(true);
      if (stage1.ok) {
        expect(stage1.data.bloodGroup).toBe("B+");
        expect(stage1.data.allergies).toEqual([]);
      }
    });

    it("validates custom patient creation and persists custom profiles through POST /api/patients", async () => {
      const invalid = validateAndBuildCustomPatient({
        name: " ",
        age: "30",
        bloodGroup: "O+",
        conditions: [],
        customConditions: "",
        allergies: [],
        customAllergies: "",
        contactName: "",
        contactPhone: "",
      });
      expect(invalid.ok).toBe(false);

      const built = buildCustomPatientProfile({
        name: "Chinedu Osei",
        age: 42,
        bloodGroup: "AB+",
        chronicConditions: ["Liver Disease", "Hypertension"],
        allergies: ["Penicillin"],
        emergencyContactName: "Amaka Osei",
        emergencyContactPhone: "+234 803 555 0100",
      });

      const createRes = await createPatientRoute(
        new Request("http://localhost/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(built),
        })
      );
      expect(createRes.status).toBe(201);

      const watchlist = getIncompatibleDrugsForPatient(built);
      expect(watchlist.some((g) => g.matchedFactor === "Liver Disease")).toBe(true);
      expect(watchlist.some((g) => g.matchedFactor === "Penicillin")).toBe(true);
      expect(evaluateDrugSafety("Paracetamol", built).hasConflicts).toBe(true);
    });

    it("deduplicates overlapping watchlist keys by group.id and merges trigger labels cleanly", () => {
      const overlapping = buildCustomPatientProfile({
        name: "Overlap Patient",
        age: 40,
        bloodGroup: "O+",
        chronicConditions: ["Gastritis", "Peptic Ulcer"],
        allergies: ["Ibuprofen / NSAIDs", "Aspirin"],
      });

      const watchlist = getIncompatibleDrugsForPatient(overlapping);
      const ids = watchlist.map((g) => g.id);
      expect(new Set(ids).size).toBe(ids.length);

      const nsaidAllergyCard = watchlist.find(
        (g) => g.factorType === "allergy" && g.drugClass.includes("NSAID")
      );
      expect(nsaidAllergyCard?.matchedFactor).toContain("Ibuprofen / NSAIDs");
      expect(nsaidAllergyCard?.matchedFactor).toContain("Aspirin");

      const ulcerCard = watchlist.find(
        (g) => g.factorType === "condition" && g.drugClass.includes("GI Bleeding")
      );
      expect(ulcerCard?.matchedFactor).toContain("Gastritis");
      expect(ulcerCard?.matchedFactor).toContain("Peptic Ulcer");
    });

    it("screens Gastritis, Glaucoma, Epilepsy, G6PD, Nigerian/UK aliases, OpenFDA precautions, and unlisted conditions", () => {
      // Brand aliases
      expect(resolveDrugAlias("Bonadol").resolved).toBe("acetaminophen");
      expect(resolveDrugAlias("Bunadol").resolved).toBe("acetaminophen");
      expect(resolveDrugAlias("Piriton").resolved).toBe("chlorpheniramine");
      expect(resolveDrugAlias("Ciprotab").resolved).toBe("ciprofloxacin");
      expect(resolveDrugAlias("Zithromax").resolved).toBe("azithromycin");
      expect(resolveDrugAlias("Coartem").resolved).toBe("artemether lumefantrine");
      expect(resolveDrugAlias("Buscopan").resolved).toBe("hyoscine butylbromide");
      expect(resolveDrugAlias("Plavix").resolved).toBe("clopidogrel");
      expect(resolveDrugAlias("Benadryl").resolved).toBe("diphenhydramine");
      expect(resolveDrugAlias("Phenergan").resolved).toBe("promethazine");
      expect(resolveDrugAlias("Ultram").resolved).toBe("tramadol");

      // Gastritis flags NSAIDs while Bonadol (acetaminophen) returns 0 conflicts & mandatory disclaimer
      const gastritisPatient = buildCustomPatientProfile({
        name: "Gastritis Test",
        age: 34,
        bloodGroup: "A+",
        chronicConditions: ["Gastritis"],
        allergies: [],
      });
      expect(evaluateDrugSafety("Ibuprofen", gastritisPatient).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Diclofenac", gastritisPatient).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Aspirin", gastritisPatient).hasConflicts).toBe(true);
      const bonadol = evaluateDrugSafety("Bonadol", gastritisPatient);
      expect(bonadol.hasConflicts).toBe(false);
      expect(bonadol.disclaimer).toBe(NO_CONFLICT_DISCLAIMER);

      // Glaucoma, Epilepsy, G6PD offline rules + OpenFDA precautions screening
      const glaucomaPatient = buildCustomPatientProfile({
        name: "Glaucoma Test",
        age: 62,
        bloodGroup: "B+",
        chronicConditions: ["Glaucoma"],
        allergies: [],
      });
      expect(evaluateDrugSafety("Promethazine", glaucomaPatient).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Pseudoephedrine", glaucomaPatient).hasConflicts).toBe(true);
      const promethazineFda: OpenFdaLabelRecord = {
        openfda: { generic_name: ["PROMETHAZINE HYDROCHLORIDE"] },
        precautions: [
          "PRECAUTIONS Promethazine should be used with caution in patients with narrow-angle glaucoma.",
        ],
      };
      const glaucomaFdaHits = screenOpenFdaLabelAgainstPatient(
        promethazineFda,
        "Promethazine",
        glaucomaPatient
      );
      expect(glaucomaFdaHits.some((c) => c.sourceLabel.includes("Precautions"))).toBe(true);

      const epilepsyPatient = buildCustomPatientProfile({
        name: "Epilepsy Test",
        age: 29,
        bloodGroup: "O-",
        chronicConditions: ["Epilepsy"],
        allergies: [],
      });
      expect(evaluateDrugSafety("Ciprofloxacin", epilepsyPatient).hasConflicts).toBe(true);

      const g6pdPatient = buildCustomPatientProfile({
        name: "G6PD Test",
        age: 24,
        bloodGroup: "O+",
        chronicConditions: ["G6PD Deficiency"],
        allergies: [],
      });
      expect(evaluateDrugSafety("Sulfamethoxazole", g6pdPatient).hasConflicts).toBe(true);
      expect(evaluateDrugSafety("Nitrofurantoin", g6pdPatient).hasConflicts).toBe(true);
      const nitroFda: OpenFdaLabelRecord = {
        openfda: { generic_name: ["NITROFURANTOIN"] },
        precautions: [
          "Cases of hemolytic anemia of the primaquine-sensitivity type have been induced by nitrofurantoin in patients with glucose-6-phosphate dehydrogenase deficiency.",
        ],
      };
      expect(
        screenOpenFdaLabelAgainstPatient(nitroFda, "Nitrofurantoin", g6pdPatient).length
      ).toBeGreaterThan(0);

      // selectBestOpenFdaLabel rewards labels with precautions / ask_a_doctor over sparse repackager records
      const chosen = selectBestOpenFdaLabel(
        [
          { openfda: { generic_name: ["NITROFURANTOIN"] } },
          {
            openfda: { generic_name: ["NITROFURANTOIN"] },
            precautions: ["Complete precautions section"],
            warnings_and_cautions: ["Complete warnings"],
          },
        ],
        "nitrofurantoin"
      );
      expect(chosen?.precautions?.[0]).toContain("Complete precautions");

      // Arbitrary unlisted condition (Myasthenia Gravis) screens dynamically via OpenFDA boxed_warning
      const myastheniaPatient = buildCustomPatientProfile({
        name: "Rare Condition Test",
        age: 48,
        bloodGroup: "AB-",
        chronicConditions: ["Myasthenia Gravis"],
        allergies: [],
      });
      const ciproLabel: OpenFdaLabelRecord = {
        openfda: { generic_name: ["CIPROFLOXACIN"] },
        boxed_warning: [
          "WARNING: Fluoroquinolones may exacerbate muscle weakness in patients with myasthenia gravis. Avoid ciprofloxacin in patients with known history of myasthenia gravis.",
        ],
      };
      const mgConflicts = screenOpenFdaLabelAgainstPatient(
        ciproLabel,
        "Ciprofloxacin",
        myastheniaPatient
      );
      expect(mgConflicts).toHaveLength(1);
      expect(mgConflicts[0].severity).toBe("HIGH");
      expect(mgConflicts[0].matchedFactor).toBe("Myasthenia Gravis");
    });

    it("persists and merges saved custom profiles alongside built-in presets without losing them on switch", async () => {
      const custom1 = buildCustomPatientProfile({
        name: "Kemi Adeyemi",
        age: 38,
        bloodGroup: "A-",
        chronicConditions: ["Glaucoma", "Gastritis"],
        allergies: ["Sulfa"],
      });
      await createPatientRoute(
        new Request("http://localhost/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(custom1),
        })
      );

      // Switch to Tunde demo preset on server; custom profile must remain in GET /api/patients?list=true
      await createPatientRoute(
        new Request("http://localhost/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ loadDemo: true, presetId: DEMO_TUNDE_ID }),
        })
      );

      const listRes = await listPatientsRoute(
        new Request("http://localhost/api/patients?list=true")
      );
      expect(listRes.status).toBe(200);
      const listData = (await listRes.json()) as { patients: typeof custom1[] };

      const localOnly = buildCustomPatientProfile({
        name: "Offline Test User",
        age: 50,
        bloodGroup: "O+",
        chronicConditions: ["Gout"],
        allergies: [],
      });

      const merged = mergeCustomProfiles([localOnly], listData.patients);
      expect(merged.some((p) => p.patientId === custom1.patientId)).toBe(true);
      expect(merged.some((p) => p.patientId === localOnly.patientId)).toBe(true);
      // Built-in demo presets are excluded from the custom profiles list
      expect(merged.some((p) => p.patientId === DEMO_PATIENT_ID)).toBe(false);
      expect(merged.some((p) => p.patientId === DEMO_TUNDE_ID)).toBe(false);

      // Dismissed IDs filter out offline-removed profiles until server delete completes
      const afterDismiss = mergeCustomProfiles(
        [localOnly],
        listData.patients,
        new Set([custom1.patientId])
      );
      expect(afterDismiss.some((p) => p.patientId === custom1.patientId)).toBe(false);

      // DELETE /api/patients deletes custom profiles so they do not resurrect on reload, while protecting demo presets
      const deletePresetRes = await deletePatientRoute(
        new Request(`http://localhost/api/patients?patientId=${DEMO_PATIENT_ID}`, {
          method: "DELETE",
        })
      );
      expect(deletePresetRes.status).toBe(400);

      const deleteCustomRes = await deletePatientRoute(
        new Request(
          `http://localhost/api/patients?patientId=${encodeURIComponent(custom1.patientId)}`,
          { method: "DELETE" }
        )
      );
      expect(deleteCustomRes.status).toBe(200);
      const deleteBody = (await deleteCustomRes.json()) as { deleted: boolean };
      expect(deleteBody.deleted).toBe(true);

      const listAfterDeleteRes = await listPatientsRoute(
        new Request("http://localhost/api/patients?list=true")
      );
      const listAfterDelete = (await listAfterDeleteRes.json()) as {
        patients: typeof custom1[];
      };
      expect(
        listAfterDelete.patients.some((p) => p.patientId === custom1.patientId)
      ).toBe(false);
    });
  });
});
