import type { DrugConflict, DrugLookupResult, PatientProfile } from "./types";

export const NO_CONFLICT_DISCLAIMER =
  "No conflict found in the demo rules. This does not confirm that this medication is safe. Verify with a licensed clinician or pharmacist.";

interface DrugRuleDefinition {
  ruleId: string;
  severity: "HIGH" | "MODERATE";
  matchedCategory: string;
  drugTerms: string[];
  allergyTriggers?: string[];
  conditionTriggers?: string[];
  medicationTriggers?: string[];
  reasonTemplate: (drug: string, trigger: string) => string;
  sourceLabel: string;
}

const DRUG_RULES: DrugRuleDefinition[] = [
  {
    ruleId: "ALLERGY_PENICILLIN_BETA_LACTAM",
    severity: "HIGH",
    matchedCategory: "Penicillin / Beta-Lactam Allergy",
    drugTerms: [
      "penicillin",
      "amoxicillin",
      "ampicillin",
      "augmentin",
      "co-amoxiclav",
      "amoxicillin-clavulanate",
      "flucloxacillin",
      "piperacillin",
      "phenoxymethylpenicillin",
    ],
    allergyTriggers: ["penicillin", "amoxicillin", "ampicillin", "beta-lactam", "augmentin"],
    reasonTemplate: (drug, trigger) =>
      `${drug} belongs to the penicillin / beta-lactam antibiotic class and conflicts with documented "${trigger}" allergy (anaphylaxis / hypersensitivity risk).`,
    sourceLabel: "Local Rule Engine: Beta-Lactam Allergy Cross-Reactivity",
  },
  {
    ruleId: "ALLERGY_NSAID_IBUPROFEN",
    severity: "HIGH",
    matchedCategory: "NSAID / Ibuprofen Allergy",
    drugTerms: [
      "ibuprofen",
      "advil",
      "motrin",
      "nurofen",
      "naproxen",
      "aleve",
      "diclofenac",
      "voltaren",
      "aspirin",
      "ketorolac",
      "celecoxib",
      "piroxicam",
      "mefenamic",
      "indomethacin",
    ],
    allergyTriggers: ["ibuprofen", "nsaid", "nsaids", "aspirin", "naproxen", "diclofenac"],
    reasonTemplate: (drug, trigger) =>
      `${drug} is an NSAID and conflicts with documented "${trigger}" allergy.`,
    sourceLabel: "Local Rule Engine: NSAID Hypersensitivity Check",
  },
  {
    ruleId: "CONDITION_NSAID_ASTHMA",
    severity: "HIGH",
    matchedCategory: "NSAID + Asthma Exacerbation Risk",
    drugTerms: [
      "ibuprofen",
      "advil",
      "motrin",
      "nurofen",
      "naproxen",
      "diclofenac",
      "aspirin",
      "ketorolac",
      "indomethacin",
      "mefenamic",
    ],
    conditionTriggers: ["asthma"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) can precipitate severe bronchospasm in patients with "${trigger}" (NSAID-exacerbated respiratory disease).`,
    sourceLabel: "Local Rule Engine: NSAID-Asthma Contraindication",
  },
  {
    ruleId: "CONDITION_NSAID_ULCER",
    severity: "HIGH",
    matchedCategory: "NSAID + Peptic Ulcer / GI Bleed Risk",
    drugTerms: [
      "ibuprofen",
      "naproxen",
      "diclofenac",
      "aspirin",
      "ketorolac",
      "indomethacin",
      "piroxicam",
    ],
    conditionTriggers: ["ulcer", "peptic ulcer", "gastric ulcer", "gi bleed", "gastrointestinal bleed"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) increases gastrointestinal bleeding and perforation risk with documented "${trigger}".`,
    sourceLabel: "Local Rule Engine: NSAID-GI Ulcer Contraindication",
  },
  {
    ruleId: "CONDITION_BETA_BLOCKER_ASTHMA",
    severity: "HIGH",
    matchedCategory: "Beta-Blocker + Asthma Bronchospasm Risk",
    drugTerms: [
      "propranolol",
      "atenolol",
      "metoprolol",
      "carvedilol",
      "bisoprolol",
      "nadolol",
      "timolol",
      "labetalol",
      "sotalol",
    ],
    conditionTriggers: ["asthma", "copd", "bronchospasm"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (beta-blocker) may trigger acute bronchospasm and blunt bronchodilator response in "${trigger}".`,
    sourceLabel: "Local Rule Engine: Beta-Blocker Respiratory Contraindication",
  },
  {
    ruleId: "ALLERGY_SULFA",
    severity: "HIGH",
    matchedCategory: "Sulfonamide (Sulfa) Allergy",
    drugTerms: [
      "sulfa",
      "sulfamethoxazole",
      "co-trimoxazole",
      "cotrimoxazole",
      "bactrim",
      "septrin",
      "sulfadiazine",
      "sulfasalazine",
      "trimethoprim-sulfamethoxazole",
    ],
    allergyTriggers: ["sulfa", "sulfonamide", "sulfamethoxazole", "bactrim", "septrin", "co-trimoxazole"],
    reasonTemplate: (drug, trigger) =>
      `${drug} is a sulfonamide medication and conflicts with documented "${trigger}" allergy.`,
    sourceLabel: "Local Rule Engine: Sulfonamide Hypersensitivity Check",
  },
  {
    ruleId: "ALLERGY_ACE_INHIBITOR",
    severity: "HIGH",
    matchedCategory: "ACE Inhibitor Contraindication",
    drugTerms: ["lisinopril", "enalapril", "ramipril", "captopril", "perindopril"],
    allergyTriggers: ["ace inhibitor", "lisinopril", "enalapril", "ramipril"],
    conditionTriggers: ["angioedema", "pregnancy"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (ACE inhibitor) is contraindicated with documented "${trigger}".`,
    sourceLabel: "Local Rule Engine: ACE Inhibitor Safety Rule",
  },
  {
    ruleId: "INTERACTION_WARFARIN_NSAID",
    severity: "HIGH",
    matchedCategory: "Anticoagulant + NSAID Bleeding Interaction",
    drugTerms: ["ibuprofen", "naproxen", "diclofenac", "aspirin", "ketorolac"],
    medicationTriggers: ["warfarin", "apixaban", "rivaroxaban"],
    reasonTemplate: (drug, trigger) =>
      `${drug} combined with active anticoagulant "${trigger}" substantially increases major bleeding risk.`,
    sourceLabel: "Local Rule Engine: Anticoagulant Drug-Drug Interaction",
  },
];

function normalise(value: string): string {
  return value.trim().toLowerCase();
}

function matchesTerm(haystack: string, terms: string[]): boolean {
  const clean = normalise(haystack);
  return terms.some((term) => clean === term || clean.includes(term) || term.includes(clean));
}

function findMatchingEntry(entries: string[], triggers?: string[]): string | null {
  if (!triggers || triggers.length === 0) return null;
  for (const entry of entries) {
    const cleanEntry = normalise(entry);
    if (!cleanEntry) continue;
    for (const trigger of triggers) {
      if (cleanEntry.includes(trigger) || trigger.includes(cleanEntry)) {
        return entry;
      }
    }
  }
  return null;
}

export function evaluateDrugSafety(
  drugQuery: string,
  patient: Pick<PatientProfile, "allergies" | "chronicConditions" | "medications">
): DrugLookupResult {
  const trimmedQuery = drugQuery.trim();
  const checkedAt = new Date().toISOString();
  if (!trimmedQuery) {
    return {
      query: "",
      hasConflicts: false,
      conflicts: [],
      disclaimer: NO_CONFLICT_DISCLAIMER,
      checkedAt,
    };
  }

  const conflicts: DrugConflict[] = [];
  const medNames = patient.medications.map((m) => m.name);

  for (const rule of DRUG_RULES) {
    if (!matchesTerm(trimmedQuery, rule.drugTerms)) {
      continue;
    }

    const matchedAllergy = findMatchingEntry(patient.allergies, rule.allergyTriggers);
    if (matchedAllergy) {
      conflicts.push({
        ruleId: rule.ruleId,
        severity: rule.severity,
        matchedCategory: rule.matchedCategory,
        matchedTrigger: `Allergy: ${matchedAllergy}`,
        reason: rule.reasonTemplate(trimmedQuery, matchedAllergy),
        sourceLabel: rule.sourceLabel,
      });
    }

    const matchedCondition = findMatchingEntry(patient.chronicConditions, rule.conditionTriggers);
    if (matchedCondition) {
      conflicts.push({
        ruleId: rule.ruleId,
        severity: rule.severity,
        matchedCategory: rule.matchedCategory,
        matchedTrigger: `Condition: ${matchedCondition}`,
        reason: rule.reasonTemplate(trimmedQuery, matchedCondition),
        sourceLabel: rule.sourceLabel,
      });
    }

    const matchedMedication = findMatchingEntry(medNames, rule.medicationTriggers);
    if (matchedMedication) {
      conflicts.push({
        ruleId: rule.ruleId,
        severity: rule.severity,
        matchedCategory: rule.matchedCategory,
        matchedTrigger: `Medication: ${matchedMedication}`,
        reason: rule.reasonTemplate(trimmedQuery, matchedMedication),
        sourceLabel: rule.sourceLabel,
      });
    }
  }

  return {
    query: trimmedQuery,
    hasConflicts: conflicts.length > 0,
    conflicts,
    disclaimer: NO_CONFLICT_DISCLAIMER,
    checkedAt,
  };
}
