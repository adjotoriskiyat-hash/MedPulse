import type {
  DrugConflict,
  DrugLookupResult,
  IncompatibleDrugGroup,
  PatientProfile,
} from "./types";

export const NO_CONFLICT_DISCLAIMER =
  "No conflict found in the demo rules. This does not confirm that this medication is safe. Verify with a licensed clinician or pharmacist.";

export const WATCHLIST_DISCLAIMER =
  "Decision support only — not medical advice; verify with a licensed clinician or pharmacist.";

export type PatientDrugContext = Pick<
  PatientProfile,
  "allergies" | "chronicConditions" | "medications"
>;

/**
 * Maps common UK, Nigerian, and international brand/generic names to US/FDA generics
 * so offline rule matching and OpenFDA label queries resolve consistently.
 */
export const DRUG_ALIAS_MAP: Record<string, string> = {
  paracetamol: "acetaminophen",
  panadol: "acetaminophen",
  "emzor paracetamol": "acetaminophen",
  tylenol: "acetaminophen",
  salbutamol: "albuterol",
  ventolin: "albuterol",
  astalin: "albuterol",
  augmentin: "amoxicillin clavulanate",
  amoxiclav: "amoxicillin clavulanate",
  "co-amoxiclav": "amoxicillin clavulanate",
  "amoxicillin-clavulanate": "amoxicillin clavulanate",
  ampiclox: "ampicillin cloxacillin",
  cataflam: "diclofenac",
  voltaren: "diclofenac",
  voltarol: "diclofenac",
  feldene: "piroxicam",
  flagyl: "metronidazole",
  brufen: "ibuprofen",
  advil: "ibuprofen",
  motrin: "ibuprofen",
  nurofen: "ibuprofen",
  disprin: "aspirin",
  vasoprin: "aspirin",
  aleve: "naproxen",
  septrin: "sulfamethoxazole trimethoprim",
  bactrim: "sulfamethoxazole trimethoprim",
  "co-trimoxazole": "sulfamethoxazole trimethoprim",
  cotrimoxazole: "sulfamethoxazole trimethoprim",
  tenormin: "atenolol",
  inderal: "propranolol",
  lopressor: "metoprolol",
  zestril: "lisinopril",
  glucophage: "metformin",
  sudafed: "pseudoephedrine",
  lasix: "furosemide",
};

export interface ResolvedDrugQuery {
  raw: string;
  resolved: string;
  aliasMatched: boolean;
}

export function resolveDrugAlias(query: string): ResolvedDrugQuery {
  const raw = query.trim();
  const clean = raw
    .toLowerCase()
    .replace(/\b\d+\s*(mg|mcg|g|ml)\b/gi, "")
    .replace(/\b(tablets?|capsules?|inhaler|syrup|suspension|reliever|preventer)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) {
    return { raw, resolved: raw, aliasMatched: false };
  }

  if (DRUG_ALIAS_MAP[clean]) {
    return { raw, resolved: DRUG_ALIAS_MAP[clean], aliasMatched: true };
  }

  for (const [alias, canonical] of Object.entries(DRUG_ALIAS_MAP)) {
    if (clean === alias || clean.includes(alias)) {
      return { raw, resolved: canonical, aliasMatched: true };
    }
  }

  return { raw, resolved: clean, aliasMatched: false };
}

export interface NormalisedFactor {
  factorType: "condition" | "allergy" | "medication";
  originalLabel: string;
  keys: string[];
  synonyms: string[];
}

interface FactorTaxonomyEntry {
  key: string;
  matchPatterns: string[];
  synonyms: string[];
}

const FACTOR_TAXONOMY: FactorTaxonomyEntry[] = [
  {
    key: "asthma",
    matchPatterns: ["asthma", "bronchospasm", "reactive airway", "wheez"],
    synonyms: ["asthma", "asthmatic", "bronchospasm", "wheezing", "reactive airway"],
  },
  {
    key: "copd",
    matchPatterns: ["copd", "chronic obstructive", "emphysema", "chronic bronchitis"],
    synonyms: ["copd", "chronic obstructive pulmonary", "bronchospasm", "emphysema"],
  },
  {
    key: "hypertension",
    matchPatterns: ["hypertension", "high blood pressure", "htn", "elevated blood pressure"],
    synonyms: ["hypertension", "high blood pressure", "hypertensive", "blood pressure elevation"],
  },
  {
    key: "peptic_ulcer",
    matchPatterns: ["ulcer", "gerd", "gastritis", "gi bleed", "gastrointestinal bleed", "reflux"],
    synonyms: [
      "peptic ulcer",
      "gastric ulcer",
      "duodenal ulcer",
      "gastrointestinal bleeding",
      "gastrointestinal ulceration",
      "stomach bleeding",
      "ulcer",
    ],
  },
  {
    key: "kidney_disease",
    matchPatterns: ["kidney", "renal", "ckd", "nephropath", "dialysis"],
    synonyms: [
      "renal impairment",
      "renal failure",
      "renal disease",
      "kidney disease",
      "kidney impairment",
      "nephrotoxicity",
    ],
  },
  {
    key: "liver_disease",
    matchPatterns: ["liver", "hepatic", "cirrhosis", "hepatitis"],
    synonyms: [
      "hepatic impairment",
      "hepatic disease",
      "liver disease",
      "liver failure",
      "cirrhosis",
      "hepatotoxicity",
    ],
  },
  {
    key: "diabetes",
    matchPatterns: ["diabetes", "diabetic", "dm1", "dm2", "hyperglyc"],
    synonyms: ["diabetes", "diabetic", "hyperglycemia", "hypoglycemia", "blood glucose"],
  },
  {
    key: "pregnancy",
    matchPatterns: ["pregnan", "gestation", "expecting", "trimester"],
    synonyms: ["pregnancy", "pregnant", "fetal toxicity", "fetal harm", "teratogenic"],
  },
  {
    key: "angioedema",
    matchPatterns: ["angioedema"],
    synonyms: ["angioedema"],
  },
  {
    key: "penicillin",
    matchPatterns: ["penicillin", "amoxicillin", "ampicillin", "beta-lactam", "augmentin", "cloxacillin"],
    synonyms: [
      "penicillin",
      "beta-lactam",
      "amoxicillin",
      "ampicillin",
      "cloxacillin",
      "aminopenicillin",
    ],
  },
  {
    key: "nsaid",
    matchPatterns: ["ibuprofen", "nsaid", "aspirin", "naproxen", "diclofenac", "salicylate", "piroxicam"],
    synonyms: [
      "nsaid",
      "nonsteroidal anti-inflammatory",
      "ibuprofen",
      "aspirin",
      "salicylate",
      "diclofenac",
      "naproxen",
    ],
  },
  {
    key: "sulfa",
    matchPatterns: ["sulfa", "sulfonamide", "sulfamethoxazole", "bactrim", "septrin", "co-trimoxazole"],
    synonyms: ["sulfonamide", "sulfa", "sulfamethoxazole", "co-trimoxazole"],
  },
  {
    key: "ace_inhibitor",
    matchPatterns: ["ace inhibitor", "lisinopril", "enalapril", "ramipril", "captopril", "perindopril"],
    synonyms: ["ace inhibitor", "angiotensin converting enzyme", "lisinopril", "enalapril", "ramipril"],
  },
  {
    key: "anticoagulant",
    matchPatterns: ["warfarin", "apixaban", "rivaroxaban", "anticoagulant"],
    synonyms: ["warfarin", "anticoagulant", "apixaban", "rivaroxaban"],
  },
  {
    key: "beta_agonist",
    matchPatterns: ["salbutamol", "albuterol", "ventolin", "terbutaline"],
    synonyms: ["albuterol", "salbutamol", "beta-agonist", "bronchodilator"],
  },
];

function extractTaxonomyForLabel(rawLabel: string): { keys: string[]; synonyms: string[] } {
  const clean = rawLabel.trim().toLowerCase();
  const keys = new Set<string>();
  const synonyms = new Set<string>();
  if (clean.length >= 3) {
    synonyms.add(clean);
  }
  const resolved = resolveDrugAlias(rawLabel);
  if (resolved.aliasMatched && resolved.resolved.length >= 3) {
    synonyms.add(resolved.resolved);
  }

  for (const entry of FACTOR_TAXONOMY) {
    if (entry.matchPatterns.some((pattern) => clean.includes(pattern))) {
      keys.add(entry.key);
      for (const syn of entry.synonyms) {
        synonyms.add(syn);
      }
    }
  }

  return {
    keys: Array.from(keys),
    synonyms: Array.from(synonyms),
  };
}

export function normalisePatientFactors(patient: PatientDrugContext): NormalisedFactor[] {
  const factors: NormalisedFactor[] = [];

  for (const allergy of patient.allergies) {
    if (!allergy.trim()) continue;
    const { keys, synonyms } = extractTaxonomyForLabel(allergy);
    factors.push({ factorType: "allergy", originalLabel: allergy, keys, synonyms });
  }

  for (const cond of patient.chronicConditions) {
    if (!cond.trim()) continue;
    const { keys, synonyms } = extractTaxonomyForLabel(cond);
    factors.push({ factorType: "condition", originalLabel: cond, keys, synonyms });
  }

  for (const med of patient.medications) {
    if (!med.name.trim()) continue;
    const { keys, synonyms } = extractTaxonomyForLabel(med.name);
    factors.push({ factorType: "medication", originalLabel: med.name, keys, synonyms });
  }

  return factors;
}

const NSAID_TERMS = [
  "ibuprofen",
  "brufen",
  "advil",
  "motrin",
  "nurofen",
  "naproxen",
  "aleve",
  "diclofenac",
  "cataflam",
  "voltaren",
  "voltarol",
  "aspirin",
  "disprin",
  "vasoprin",
  "ketorolac",
  "celecoxib",
  "piroxicam",
  "feldene",
  "mefenamic",
  "indomethacin",
  "meloxicam",
  "etoricoxib",
];

const BETA_BLOCKER_TERMS = [
  "propranolol",
  "inderal",
  "atenolol",
  "tenormin",
  "metoprolol",
  "lopressor",
  "carvedilol",
  "bisoprolol",
  "nadolol",
  "timolol",
  "labetalol",
  "sotalol",
];

const PENICILLIN_TERMS = [
  "penicillin",
  "amoxicillin",
  "amoxicillin clavulanate",
  "ampicillin",
  "ampicillin cloxacillin",
  "ampiclox",
  "cloxacillin",
  "augmentin",
  "amoxiclav",
  "co-amoxiclav",
  "amoxicillin-clavulanate",
  "flucloxacillin",
  "piperacillin",
  "phenoxymethylpenicillin",
];

const CORTICOSTEROID_TERMS = [
  "prednisolone",
  "prednisone",
  "dexamethasone",
  "hydrocortisone",
  "methylprednisolone",
];

interface DrugRuleDefinition {
  ruleId: string;
  severity: "HIGH" | "MODERATE";
  matchedCategory: string;
  drugTerms: string[];
  allergyKeys?: string[];
  conditionKeys?: string[];
  medicationKeys?: string[];
  reasonTemplate: (drug: string, trigger: string) => string;
  sourceLabel: string;
}

const DRUG_RULES: DrugRuleDefinition[] = [
  {
    ruleId: "ALLERGY_PENICILLIN_BETA_LACTAM",
    severity: "HIGH",
    matchedCategory: "Penicillin / Beta-Lactam Allergy",
    drugTerms: PENICILLIN_TERMS,
    allergyKeys: ["penicillin"],
    reasonTemplate: (drug, trigger) =>
      `${drug} belongs to the penicillin / beta-lactam antibiotic class and conflicts with documented "${trigger}" allergy (anaphylaxis / hypersensitivity risk).`,
    sourceLabel: "Offline Rule: Beta-Lactam Allergy Cross-Reactivity",
  },
  {
    ruleId: "ALLERGY_NSAID_IBUPROFEN",
    severity: "HIGH",
    matchedCategory: "NSAID / Ibuprofen Allergy",
    drugTerms: NSAID_TERMS,
    allergyKeys: ["nsaid"],
    reasonTemplate: (drug, trigger) =>
      `${drug} is an NSAID / salicylate painkiller and conflicts with documented "${trigger}" allergy.`,
    sourceLabel: "Offline Rule: NSAID Hypersensitivity Check",
  },
  {
    ruleId: "CONDITION_NSAID_ASTHMA",
    severity: "HIGH",
    matchedCategory: "NSAID + Asthma Exacerbation Risk",
    drugTerms: NSAID_TERMS,
    conditionKeys: ["asthma"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) can precipitate severe bronchospasm in patients with "${trigger}" (NSAID-exacerbated respiratory disease).`,
    sourceLabel: "Offline Rule: NSAID-Asthma Contraindication",
  },
  {
    ruleId: "CONDITION_NSAID_ULCER",
    severity: "HIGH",
    matchedCategory: "NSAID + Peptic Ulcer / GI Bleed Risk",
    drugTerms: NSAID_TERMS,
    conditionKeys: ["peptic_ulcer"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) increases gastrointestinal bleeding and perforation risk with documented "${trigger}".`,
    sourceLabel: "Offline Rule: NSAID-GI Ulcer Contraindication",
  },
  {
    ruleId: "CONDITION_NSAID_HYPERTENSION",
    severity: "MODERATE",
    matchedCategory: "NSAID + Hypertension Blood Pressure Risk",
    drugTerms: NSAID_TERMS.filter((t) => t !== "aspirin" && t !== "disprin" && t !== "vasoprin"),
    conditionKeys: ["hypertension"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) promotes fluid retention and can elevate blood pressure or blunt antihypertensive therapy in "${trigger}".`,
    sourceLabel: "Offline Rule: NSAID-Hypertension Caution",
  },
  {
    ruleId: "CONDITION_DECONGESTANT_HYPERTENSION",
    severity: "HIGH",
    matchedCategory: "Oral Decongestant + Hypertension Spike Risk",
    drugTerms: ["pseudoephedrine", "sudafed", "phenylephrine", "ephedrine"],
    conditionKeys: ["hypertension"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (vasoconstrictor decongestant) can cause acute blood pressure spikes in "${trigger}".`,
    sourceLabel: "Offline Rule: Sympathomimetic-Hypertension Contraindication",
  },
  {
    ruleId: "CONDITION_NSAID_KIDNEY",
    severity: "HIGH",
    matchedCategory: "NSAID + Kidney / Renal Disease Risk",
    drugTerms: NSAID_TERMS,
    conditionKeys: ["kidney_disease"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) reduces renal perfusion and risks acute kidney injury in "${trigger}".`,
    sourceLabel: "Offline Rule: NSAID Nephrotoxicity Check",
  },
  {
    ruleId: "CONDITION_METFORMIN_KIDNEY",
    severity: "HIGH",
    matchedCategory: "Metformin + Renal Impairment Risk",
    drugTerms: ["metformin", "glucophage"],
    conditionKeys: ["kidney_disease"],
    reasonTemplate: (drug, trigger) =>
      `${drug} carries lactic acidosis risk when kidney clearance is reduced ("${trigger}"); renal dosing review required.`,
    sourceLabel: "Offline Rule: Metformin-Renal Safety Check",
  },
  {
    ruleId: "CONDITION_ACETAMINOPHEN_LIVER",
    severity: "MODERATE",
    matchedCategory: "Paracetamol / Acetaminophen + Liver Disease Caution",
    drugTerms: ["acetaminophen", "paracetamol", "panadol", "tylenol"],
    conditionKeys: ["liver_disease"],
    reasonTemplate: (drug, trigger) =>
      `${drug} requires reduced maximum daily dosing and clinician review in "${trigger}" due to hepatotoxicity risk.`,
    sourceLabel: "Offline Rule: Hepatic Acetaminophen Caution",
  },
  {
    ruleId: "CONDITION_STEROID_DIABETES",
    severity: "MODERATE",
    matchedCategory: "Systemic Corticosteroid + Diabetes Hyperglycaemia Risk",
    drugTerms: CORTICOSTEROID_TERMS,
    conditionKeys: ["diabetes"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (corticosteroid) can markedly elevate blood glucose in "${trigger}".`,
    sourceLabel: "Offline Rule: Corticosteroid-Diabetes Caution",
  },
  {
    ruleId: "CONDITION_STEROID_ULCER",
    severity: "MODERATE",
    matchedCategory: "Oral Corticosteroid + GI Ulcer Risk",
    drugTerms: CORTICOSTEROID_TERMS,
    conditionKeys: ["peptic_ulcer"],
    reasonTemplate: (drug, trigger) =>
      `${drug} increases gastric mucosal irritation and ulcer bleeding risk in "${trigger}".`,
    sourceLabel: "Offline Rule: Corticosteroid-GI Ulcer Caution",
  },
  {
    ruleId: "CONDITION_BETA_BLOCKER_ASTHMA",
    severity: "HIGH",
    matchedCategory: "Beta-Blocker + Asthma Bronchospasm Risk",
    drugTerms: BETA_BLOCKER_TERMS,
    conditionKeys: ["asthma", "copd"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (beta-blocker) may trigger acute bronchospasm and blunt bronchodilator response in "${trigger}".`,
    sourceLabel: "Offline Rule: Beta-Blocker Respiratory Contraindication",
  },
  {
    ruleId: "CONDITION_BETA_BLOCKER_DIABETES",
    severity: "MODERATE",
    matchedCategory: "Beta-Blocker + Hypoglycaemia Masking Risk",
    drugTerms: BETA_BLOCKER_TERMS,
    conditionKeys: ["diabetes"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (beta-blocker) can mask tachycardia warning signs of low blood sugar in "${trigger}".`,
    sourceLabel: "Offline Rule: Beta-Blocker-Diabetes Caution",
  },
  {
    ruleId: "ALLERGY_SULFA",
    severity: "HIGH",
    matchedCategory: "Sulfonamide (Sulfa) Allergy",
    drugTerms: [
      "sulfa",
      "sulfamethoxazole",
      "sulfamethoxazole trimethoprim",
      "co-trimoxazole",
      "cotrimoxazole",
      "bactrim",
      "septrin",
      "sulfadiazine",
      "sulfasalazine",
      "trimethoprim-sulfamethoxazole",
    ],
    allergyKeys: ["sulfa"],
    reasonTemplate: (drug, trigger) =>
      `${drug} is a sulfonamide medication and conflicts with documented "${trigger}" allergy.`,
    sourceLabel: "Offline Rule: Sulfonamide Hypersensitivity Check",
  },
  {
    ruleId: "ALLERGY_ACE_INHIBITOR",
    severity: "HIGH",
    matchedCategory: "ACE Inhibitor Contraindication",
    drugTerms: ["lisinopril", "zestril", "enalapril", "ramipril", "captopril", "perindopril"],
    allergyKeys: ["ace_inhibitor"],
    conditionKeys: ["angioedema", "pregnancy"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (ACE inhibitor) is contraindicated with documented "${trigger}".`,
    sourceLabel: "Offline Rule: ACE Inhibitor Safety Rule",
  },
  {
    ruleId: "CONDITION_NSAID_PREGNANCY",
    severity: "HIGH",
    matchedCategory: "NSAID + Pregnancy Fetal Risk",
    drugTerms: NSAID_TERMS,
    conditionKeys: ["pregnancy"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (NSAID) carries fetal kidney and ductus arteriosus risks during "${trigger}", especially after 20 weeks.`,
    sourceLabel: "Offline Rule: Pregnancy NSAID Warning",
  },
  {
    ruleId: "CONDITION_TERATOGEN_PREGNANCY",
    severity: "HIGH",
    matchedCategory: "High-Risk Pregnancy Medication",
    drugTerms: ["warfarin", "isotretinoin", "doxycycline", "tetracycline", "methotrexate"],
    conditionKeys: ["pregnancy"],
    reasonTemplate: (drug, trigger) =>
      `${drug} is contraindicated during "${trigger}" due to established fetal harm / teratogenic risk.`,
    sourceLabel: "Offline Rule: Pregnancy Contraindication",
  },
  {
    ruleId: "INTERACTION_WARFARIN_NSAID",
    severity: "HIGH",
    matchedCategory: "Anticoagulant + NSAID Bleeding Interaction",
    drugTerms: NSAID_TERMS,
    medicationKeys: ["anticoagulant"],
    reasonTemplate: (drug, trigger) =>
      `${drug} combined with active anticoagulant "${trigger}" substantially increases major bleeding risk.`,
    sourceLabel: "Offline Rule: Anticoagulant Drug-Drug Interaction",
  },
  {
    ruleId: "INTERACTION_ACE_POTASSIUM_NSAID",
    severity: "MODERATE",
    matchedCategory: "ACE Inhibitor + Potassium / NSAID Interaction",
    drugTerms: ["potassium", "potassium chloride", "spironolactone", ...NSAID_TERMS],
    medicationKeys: ["ace_inhibitor"],
    reasonTemplate: (drug, trigger) =>
      `${drug} combined with active ACE inhibitor "${trigger}" can cause hyperkalaemia or worsened renal function.`,
    sourceLabel: "Offline Rule: ACE Inhibitor Drug-Drug Interaction",
  },
  {
    ruleId: "INTERACTION_BETA_BLOCKER_SALBUTAMOL",
    severity: "HIGH",
    matchedCategory: "Beta-Blocker + Reliever Inhaler Antagonism",
    drugTerms: BETA_BLOCKER_TERMS,
    medicationKeys: ["beta_agonist"],
    reasonTemplate: (drug, trigger) =>
      `${drug} (beta-blocker) directly antagonises active rescue bronchodilator "${trigger}".`,
    sourceLabel: "Offline Rule: Beta-Blocker / Bronchodilator Interaction",
  },
];

function matchesDrugTerms(rawQuery: string, resolvedQuery: string, terms: string[]): boolean {
  const candidates = [rawQuery.trim().toLowerCase(), resolvedQuery.trim().toLowerCase()].filter(
    Boolean
  );
  return candidates.some((candidate) =>
    terms.some(
      (term) =>
        candidate === term ||
        candidate.includes(term) ||
        (candidate.length >= 4 && term.includes(candidate))
    )
  );
}

export function evaluateDrugSafety(
  drugQuery: string,
  patient: PatientDrugContext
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

  const { resolved } = resolveDrugAlias(trimmedQuery);
  const factors = normalisePatientFactors(patient);
  const conflicts: DrugConflict[] = [];

  for (const rule of DRUG_RULES) {
    if (!matchesDrugTerms(trimmedQuery, resolved, rule.drugTerms)) {
      continue;
    }

    const pushIfMatched = (
      factorType: "allergy" | "condition" | "medication",
      requiredKeys?: string[]
    ) => {
      if (!requiredKeys || requiredKeys.length === 0) return;
      for (const factor of factors) {
        if (factor.factorType !== factorType) continue;
        const matched =
          factor.keys.some((k) => requiredKeys.includes(k)) ||
          requiredKeys.some((k) => factor.originalLabel.toLowerCase().includes(k));
        if (!matched) continue;
        const prefix =
          factorType === "allergy"
            ? "Allergy"
            : factorType === "condition"
              ? "Condition"
              : "Medication";
        conflicts.push({
          ruleId: rule.ruleId,
          origin: "local",
          severity: rule.severity,
          matchedCategory: rule.matchedCategory,
          matchedFactor: factor.originalLabel,
          matchedTrigger: `${prefix}: ${factor.originalLabel}`,
          reason: rule.reasonTemplate(trimmedQuery, factor.originalLabel),
          sourceLabel: rule.sourceLabel,
        });
      }
    };

    pushIfMatched("allergy", rule.allergyKeys);
    pushIfMatched("condition", rule.conditionKeys);
    pushIfMatched("medication", rule.medicationKeys);
  }

  return {
    query: trimmedQuery,
    resolvedQuery: resolved !== trimmedQuery.toLowerCase() ? resolved : undefined,
    hasConflicts: conflicts.length > 0,
    conflicts,
    disclaimer: NO_CONFLICT_DISCLAIMER,
    checkedAt,
  };
}

interface WatchlistTemplate {
  key: string;
  factorType: "condition" | "allergy" | "medication";
  drugClass: string;
  exampleDrugs: string[];
  reason: string;
  severity: "HIGH" | "MODERATE";
  sourceLabel: string;
}

const WATCHLIST_TEMPLATES: WatchlistTemplate[] = [
  {
    key: "penicillin",
    factorType: "allergy",
    drugClass: "Penicillin & Beta-Lactam Antibiotics",
    exampleDrugs: ["Amoxicillin", "Augmentin", "Ampiclox", "Flucloxacillin"],
    reason: "Cross-reactive beta-lactam antibiotics risk severe allergic reaction or anaphylaxis.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Beta-Lactam Allergy",
  },
  {
    key: "nsaid",
    factorType: "allergy",
    drugClass: "NSAID Painkillers & Aspirin",
    exampleDrugs: ["Ibuprofen", "Diclofenac", "Naproxen", "Aspirin", "Piroxicam"],
    reason: "NSAID hypersensitivity can cross-react across Ibuprofen, Diclofenac, Aspirin, and related painkillers.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: NSAID Allergy",
  },
  {
    key: "sulfa",
    factorType: "allergy",
    drugClass: "Sulfonamide (Sulfa) Antibiotics",
    exampleDrugs: ["Septrin", "Bactrim", "Sulfamethoxazole", "Sulfadiazine"],
    reason: "Sulfonamide medications can trigger severe skin or systemic allergic reactions.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Sulfa Allergy",
  },
  {
    key: "ace_inhibitor",
    factorType: "allergy",
    drugClass: "ACE Inhibitors",
    exampleDrugs: ["Lisinopril", "Enalapril", "Ramipril"],
    reason: "Risk of recurrent angioedema or hypersensitivity reaction.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: ACE Inhibitor Allergy",
  },
  {
    key: "asthma",
    factorType: "condition",
    drugClass: "NSAIDs & Aspirin (Bronchospasm Risk)",
    exampleDrugs: ["Aspirin", "Ibuprofen", "Diclofenac", "Naproxen"],
    reason: "NSAIDs can provoke acute bronchospasm in asthma (NSAID-exacerbated respiratory disease).",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Asthma Contraindication",
  },
  {
    key: "asthma",
    factorType: "condition",
    drugClass: "Beta-Blockers",
    exampleDrugs: ["Propranolol", "Atenolol", "Metoprolol", "Carvedilol"],
    reason: "Can tighten airways and block rescue Salbutamol/Albuterol inhalers.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Asthma Contraindication",
  },
  {
    key: "copd",
    factorType: "condition",
    drugClass: "Non-Selective Beta-Blockers",
    exampleDrugs: ["Propranolol", "Carvedilol", "Nadolol"],
    reason: "May worsen bronchospasm and blunt bronchodilator response.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: COPD Contraindication",
  },
  {
    key: "hypertension",
    factorType: "condition",
    drugClass: "Oral Decongestants (Vasoconstrictors)",
    exampleDrugs: ["Pseudoephedrine", "Sudafed", "Phenylephrine"],
    reason: "Constrict blood vessels and can trigger sharp blood pressure spikes.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Hypertension Contraindication",
  },
  {
    key: "hypertension",
    factorType: "condition",
    drugClass: "NSAID Painkillers",
    exampleDrugs: ["Ibuprofen", "Diclofenac", "Naproxen", "Piroxicam"],
    reason: "Promote sodium/fluid retention and reduce blood-pressure medication effectiveness.",
    severity: "MODERATE",
    sourceLabel: "Offline Rule: Hypertension Caution",
  },
  {
    key: "peptic_ulcer",
    factorType: "condition",
    drugClass: "NSAIDs & Aspirin (GI Bleeding Risk)",
    exampleDrugs: ["Ibuprofen", "Diclofenac", "Aspirin", "Naproxen", "Piroxicam"],
    reason: "Irritate stomach lining and significantly raise gastrointestinal bleeding or perforation risk.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Peptic Ulcer Contraindication",
  },
  {
    key: "peptic_ulcer",
    factorType: "condition",
    drugClass: "Oral Corticosteroids",
    exampleDrugs: ["Prednisolone", "Dexamethasone"],
    reason: "Increase risk of gastric ulcer irritation and upper GI bleeding.",
    severity: "MODERATE",
    sourceLabel: "Offline Rule: Peptic Ulcer Caution",
  },
  {
    key: "kidney_disease",
    factorType: "condition",
    drugClass: "NSAIDs & High-Risk Renal Drugs",
    exampleDrugs: ["Ibuprofen", "Diclofenac", "Naproxen", "Metformin"],
    reason: "NSAIDs reduce kidney blood flow; Metformin requires strict renal-function review.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Renal Safety Check",
  },
  {
    key: "liver_disease",
    factorType: "condition",
    drugClass: "High-Dose Paracetamol / Hepatotoxic Drugs",
    exampleDrugs: ["Paracetamol", "Panadol", "Methotrexate"],
    reason: "Impaired hepatic clearance raises liver toxicity risk; clinician dosing review required.",
    severity: "MODERATE",
    sourceLabel: "Offline Rule: Hepatic Safety Check",
  },
  {
    key: "diabetes",
    factorType: "condition",
    drugClass: "Systemic Corticosteroids & Non-Selective Beta-Blockers",
    exampleDrugs: ["Prednisolone", "Dexamethasone", "Propranolol"],
    reason: "Steroids spike blood sugar; beta-blockers can mask low-blood-sugar warning signs.",
    severity: "MODERATE",
    sourceLabel: "Offline Rule: Diabetes Caution",
  },
  {
    key: "pregnancy",
    factorType: "condition",
    drugClass: "ACE Inhibitors, NSAIDs & Teratogenic Drugs",
    exampleDrugs: ["Lisinopril", "Ibuprofen", "Warfarin", "Doxycycline"],
    reason: "Established fetal toxicity and pregnancy complications across trimesters.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Pregnancy Contraindication",
  },
  {
    key: "anticoagulant",
    factorType: "medication",
    drugClass: "NSAIDs & Aspirin (Major Bleeding Interaction)",
    exampleDrugs: ["Ibuprofen", "Aspirin", "Diclofenac", "Naproxen"],
    reason: "Combining NSAIDs with blood thinners markedly increases serious bleeding risk.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Anticoagulant Interaction",
  },
  {
    key: "ace_inhibitor",
    factorType: "medication",
    drugClass: "Potassium Supplements & NSAIDs",
    exampleDrugs: ["Potassium Chloride", "Spironolactone", "Ibuprofen", "Diclofenac"],
    reason: "Combined use risks elevated potassium (hyperkalaemia) or reduced kidney function.",
    severity: "MODERATE",
    sourceLabel: "Offline Rule: ACE Inhibitor Interaction",
  },
  {
    key: "beta_agonist",
    factorType: "medication",
    drugClass: "Beta-Blockers (Antagonises Reliever Inhaler)",
    exampleDrugs: ["Propranolol", "Atenolol", "Carvedilol"],
    reason: "Beta-blockers oppose the bronchodilator effect of Salbutamol/Albuterol relievers.",
    severity: "HIGH",
    sourceLabel: "Offline Rule: Inhaler Interaction",
  },
];

/**
 * Deterministically builds a proactive incompatibility watchlist from the patient's
 * recorded allergies, chronic conditions, and medications. Works 100% offline.
 */
export function getIncompatibleDrugsForPatient(
  patient: PatientDrugContext
): IncompatibleDrugGroup[] {
  const factors = normalisePatientFactors(patient);
  const results: IncompatibleDrugGroup[] = [];
  const seen = new Set<string>();

  for (const factor of factors) {
    for (const tpl of WATCHLIST_TEMPLATES) {
      if (tpl.factorType !== factor.factorType) continue;
      if (!factor.keys.includes(tpl.key)) continue;

      const dedupeKey = `${factor.factorType}:${factor.originalLabel.toLowerCase()}:${tpl.drugClass}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        id: `${tpl.factorType}-${tpl.key}-${tpl.drugClass.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        factorType: factor.factorType,
        matchedFactor: factor.originalLabel,
        drugClass: tpl.drugClass,
        exampleDrugs: tpl.exampleDrugs,
        reason: tpl.reason,
        severity: tpl.severity,
        sourceLabel: tpl.sourceLabel,
      });
    }
  }

  return results.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "HIGH" ? -1 : 1;
    const order = { allergy: 0, condition: 1, medication: 2 };
    return order[a.factorType] - order[b.factorType];
  });
}
