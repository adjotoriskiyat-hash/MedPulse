import {
  normalisePatientFactors,
  type NormalisedFactor,
  type PatientDrugContext,
} from "./drug-rules";
import type { DrugConflict } from "./types";

export interface OpenFdaLabelRecord {
  openfda?: {
    brand_name?: string[];
    generic_name?: string[];
    substance_name?: string[];
    pharm_class_epc?: string[];
  };
  contraindications?: string[];
  boxed_warning?: string[];
  do_not_use?: string[];
  warnings?: string[];
  warnings_and_cautions?: string[];
  ask_a_doctor?: string[];
  drug_interactions?: string[];
}

interface LabelSectionSpec {
  id: string;
  label: string;
  severity: "HIGH" | "MODERATE";
  getText: (record: OpenFdaLabelRecord) => string;
  allowedTypes: Array<"allergy" | "condition" | "medication">;
}

const LABEL_SECTIONS: LabelSectionSpec[] = [
  {
    id: "CONTRAINDICATIONS",
    label: "OpenFDA Drug Label — Contraindications",
    severity: "HIGH",
    getText: (r) => (r.contraindications ?? []).join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "BOXED_WARNING",
    label: "OpenFDA Drug Label — Boxed Warning",
    severity: "HIGH",
    getText: (r) => (r.boxed_warning ?? []).join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "DO_NOT_USE",
    label: "OpenFDA Drug Label — Do Not Use",
    severity: "HIGH",
    getText: (r) => (r.do_not_use ?? []).join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "WARNINGS",
    label: "OpenFDA Drug Label — Warnings",
    severity: "MODERATE",
    getText: (r) =>
      [...(r.warnings ?? []), ...(r.warnings_and_cautions ?? [])].join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "ASK_A_DOCTOR",
    label: "OpenFDA Drug Label — Ask a Doctor",
    severity: "MODERATE",
    getText: (r) => (r.ask_a_doctor ?? []).join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "DRUG_INTERACTIONS",
    label: "OpenFDA Drug Label — Drug Interactions",
    severity: "MODERATE",
    getText: (r) => (r.drug_interactions ?? []).join(" "),
    allowedTypes: ["medication", "condition"],
  },
];

const SHORT_ALLOWED_TOKENS = new Set(["copd", "ckd", "gerd", "htn"]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findSynonymMatch(
  text: string,
  synonyms: string[]
): { term: string; index: number; length: number } | null {
  for (const rawTerm of synonyms) {
    const term = rawTerm.trim().toLowerCase();
    if (!term) continue;
    if (term.length < 4 && !SHORT_ALLOWED_TOKENS.has(term)) continue;

    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    const match = pattern.exec(text);
    if (match && typeof match.index === "number") {
      return { term, index: match.index, length: match[0].length };
    }
  }
  return null;
}

export function extractReadableExcerpt(
  rawText: string,
  matchIndex: number,
  matchLength: number,
  maxLength = 260
): string {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";

  // Re-locate roughly in cleaned string if whitespace collapsed
  const safeIndex = Math.min(Math.max(0, matchIndex), Math.max(0, cleaned.length - 1));

  // Walk backwards to sentence start (up to 110 chars)
  const lookbackStart = Math.max(0, safeIndex - 110);
  const beforeSlice = cleaned.slice(lookbackStart, safeIndex);
  const lastBreak = Math.max(
    beforeSlice.lastIndexOf(". "),
    beforeSlice.lastIndexOf("; "),
    beforeSlice.lastIndexOf("• ")
  );
  const start = lastBreak >= 0 ? lookbackStart + lastBreak + 2 : lookbackStart;

  // Walk forwards to end of 1-2 sentences (up to maxLength)
  const rawEnd = Math.min(cleaned.length, start + maxLength);
  const windowText = cleaned.slice(start, rawEnd);
  const matchEndInWindow = Math.max(0, safeIndex + matchLength - start);
  const nextPeriod = windowText.indexOf(". ", matchEndInWindow);
  const end =
    nextPeriod > matchEndInWindow && nextPeriod < maxLength - 10
      ? start + nextPeriod + 1
      : rawEnd;

  const prefix = start > 0 ? "…" : "";
  const suffix = end < cleaned.length ? "…" : "";
  return `${prefix}${cleaned.slice(start, end).trim()}${suffix}`;
}

function matchPharmClasses(
  pharmClasses: string[],
  factors: NormalisedFactor[],
  drugQuery: string
): DrugConflict[] {
  if (pharmClasses.length === 0) return [];
  const joined = pharmClasses.join("; ");
  const results: DrugConflict[] = [];

  for (const factor of factors) {
    if (factor.factorType === "allergy") {
      const hit = findSynonymMatch(joined, factor.synonyms);
      if (hit) {
        results.push({
          ruleId: `OPENFDA_PHARM_CLASS_${factor.keys[0]?.toUpperCase() ?? "ALLERGY"}`,
          origin: "openfda",
          severity: "HIGH",
          matchedCategory: `FDA Pharmacologic Class Match (${factor.originalLabel})`,
          matchedFactor: factor.originalLabel,
          matchedTrigger: `Allergy: ${factor.originalLabel}`,
          reason: `OpenFDA classifies ${drugQuery} under "${joined}", which matches documented "${factor.originalLabel}" allergy.`,
          sourceLabel: "OpenFDA Drug Label — Pharmacologic Class",
          excerpt: `Pharmacologic class: ${joined}`,
        });
      }
    }

    if (
      factor.factorType === "condition" &&
      (factor.keys.includes("asthma") || factor.keys.includes("copd")) &&
      /beta-adrenergic blocker|nonsteroidal anti-inflammatory/i.test(joined)
    ) {
      results.push({
        ruleId: `OPENFDA_PHARM_CLASS_${factor.keys[0]?.toUpperCase() ?? "RESP"}`,
        origin: "openfda",
        severity: "HIGH",
        matchedCategory: `FDA Pharmacologic Class Conflict (${factor.originalLabel})`,
        matchedFactor: factor.originalLabel,
        matchedTrigger: `Condition: ${factor.originalLabel}`,
        reason: `OpenFDA classifies ${drugQuery} under "${joined}", a drug class linked to bronchospasm risk with "${factor.originalLabel}".`,
        sourceLabel: "OpenFDA Drug Label — Pharmacologic Class",
        excerpt: `Pharmacologic class: ${joined}`,
      });
    }
  }

  return results;
}

/**
 * Actively screens an OpenFDA drug label's contraindications, boxed warnings,
 * warnings, drug interactions, and pharmacologic classes against a patient's
 * actual conditions, allergies, and current medications.
 */
export function screenOpenFdaLabelAgainstPatient(
  label: OpenFdaLabelRecord,
  drugQuery: string,
  patient: PatientDrugContext
): DrugConflict[] {
  const factors = normalisePatientFactors(patient);
  if (factors.length === 0) return [];

  const conflicts: DrugConflict[] = [];
  const matchedFactorHighestSeverity = new Map<string, "HIGH" | "MODERATE">();

  const pharmMatches = matchPharmClasses(
    label.openfda?.pharm_class_epc ?? [],
    factors,
    drugQuery
  );
  for (const hit of pharmMatches) {
    conflicts.push(hit);
    matchedFactorHighestSeverity.set(
      `${hit.matchedTrigger.toLowerCase()}`,
      hit.severity
    );
  }

  for (const section of LABEL_SECTIONS) {
    const rawText = section.getText(label);
    if (!rawText || rawText.trim().length < 8) continue;
    const cleaned = rawText.replace(/\s+/g, " ").trim();

    for (const factor of factors) {
      if (!section.allowedTypes.includes(factor.factorType)) continue;
      const prefix =
        factor.factorType === "allergy"
          ? "Allergy"
          : factor.factorType === "condition"
            ? "Condition"
            : "Medication";
      const triggerKey = `${prefix}: ${factor.originalLabel}`.toLowerCase();

      // Avoid cluttering the UI with weaker warnings if a HIGH contraindication already fired for this exact factor.
      if (
        section.severity === "MODERATE" &&
        matchedFactorHighestSeverity.get(triggerKey) === "HIGH"
      ) {
        continue;
      }

      const hit = findSynonymMatch(cleaned, factor.synonyms);
      if (!hit) continue;

      const excerpt = extractReadableExcerpt(cleaned, hit.index, hit.length);
      const alreadySameSection = conflicts.some(
        (c) =>
          c.sourceLabel === section.label &&
          c.matchedFactor.toLowerCase() === factor.originalLabel.toLowerCase()
      );
      if (alreadySameSection) continue;

      conflicts.push({
        ruleId: `OPENFDA_${section.id}_${factor.keys[0]?.toUpperCase() ?? "FACTOR"}`,
        origin: "openfda",
        severity: section.severity,
        matchedCategory: `${section.label.replace("OpenFDA Drug Label — ", "FDA ")} Match`,
        matchedFactor: factor.originalLabel,
        matchedTrigger: `${prefix}: ${factor.originalLabel}`,
        reason: `OpenFDA ${section.label.replace("OpenFDA Drug Label — ", "").toLowerCase()} mentions "${hit.term}", which conflicts with recorded ${prefix.toLowerCase()} "${factor.originalLabel}".`,
        sourceLabel: section.label,
        excerpt,
      });

      const prev = matchedFactorHighestSeverity.get(triggerKey);
      if (!prev || section.severity === "HIGH") {
        matchedFactorHighestSeverity.set(triggerKey, section.severity);
      }
    }
  }

  return conflicts;
}

/**
 * Merges offline local rule conflicts with dynamic OpenFDA matches cleanly,
 * keeping all local matches and adding OpenFDA matches without duplicate noise.
 */
export function mergeDrugConflicts(
  localConflicts: DrugConflict[],
  openFdaConflicts: DrugConflict[]
): DrugConflict[] {
  const merged = [...localConflicts];
  const seenOpenFdaKeys = new Set<string>();

  for (const fda of openFdaConflicts) {
    const key = `${fda.matchedFactor.toLowerCase()}::${fda.sourceLabel.toLowerCase()}`;
    if (seenOpenFdaKeys.has(key)) continue;
    seenOpenFdaKeys.add(key);
    merged.push(fda);
  }

  return merged.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "HIGH" ? -1 : 1;
    if (a.origin !== b.origin) return a.origin === "local" ? -1 : 1;
    return 0;
  });
}
