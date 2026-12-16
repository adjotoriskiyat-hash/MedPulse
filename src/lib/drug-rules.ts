import {
  CONDITION_STOP_WORDS,
  DRUG_ALIAS_MAP,
  DRUG_RULES,
  FACTOR_TAXONOMY,
  WATCHLIST_TEMPLATES,
} from "./drug-catalog";
import type {
  DrugConflict,
  DrugLookupResult,
  IncompatibleDrugGroup,
  PatientProfile,
} from "./types";

export { DRUG_ALIAS_MAP };

export const NO_CONFLICT_DISCLAIMER =
  "No conflict found in the demo rules. This does not confirm that this medication is safe. Verify with a licensed clinician or pharmacist.";

export const WATCHLIST_DISCLAIMER =
  "Decision support only — not medical advice; verify with a licensed clinician or pharmacist.";

export type PatientDrugContext = Pick<
  PatientProfile,
  "allergies" | "chronicConditions" | "medications"
>;

export interface ResolvedDrugQuery {
  raw: string;
  resolved: string;
  aliasMatched: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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
    const boundary = new RegExp(`\\b${escapeRegExp(alias)}\\b`, "i");
    if (boundary.test(clean)) {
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

  // Fallback for arbitrary unlisted conditions/allergies (e.g., Myasthenia Gravis, Porphyria):
  // preserve meaningful raw words after filtering generic stop-words so OpenFDA screens dynamically.
  if (keys.size === 0 && clean.length >= 4) {
    const words = clean
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !CONDITION_STOP_WORDS.has(w));
    for (const word of words) {
      synonyms.add(word);
    }
    if (words.length >= 2) {
      synonyms.add(words.join(" "));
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

function mergeTriggerLabel(existingLabel: string, nextLabel: string): string {
  const existingParts = existingLabel.split(" & ").map((p) => p.trim());
  const alreadyPresent = existingParts.some(
    (part) => part.toLowerCase() === nextLabel.trim().toLowerCase()
  );
  if (alreadyPresent) return existingLabel;
  return [...existingParts, nextLabel.trim()].join(" & ");
}

/**
 * Deterministically builds a proactive incompatibility watchlist from the patient's
 * recorded allergies, chronic conditions, and medications. Deduplicates by `group.id`
 * and merges overlapping triggers into one card to prevent duplicate React keys.
 */
export function getIncompatibleDrugsForPatient(
  patient: PatientDrugContext
): IncompatibleDrugGroup[] {
  const factors = normalisePatientFactors(patient);
  const byId = new Map<string, IncompatibleDrugGroup>();

  for (const factor of factors) {
    for (const tpl of WATCHLIST_TEMPLATES) {
      if (tpl.factorType !== factor.factorType) continue;
      if (!factor.keys.includes(tpl.key)) continue;

      const id = `${tpl.factorType}-${tpl.key}-${tpl.drugClass
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}`;

      const existing = byId.get(id);
      if (existing) {
        existing.matchedFactor = mergeTriggerLabel(
          existing.matchedFactor,
          factor.originalLabel
        );
        if (tpl.severity === "HIGH") {
          existing.severity = "HIGH";
        }
        continue;
      }

      byId.set(id, {
        id,
        factorType: factor.factorType,
        matchedFactor: factor.originalLabel,
        drugClass: tpl.drugClass,
        exampleDrugs: [...tpl.exampleDrugs],
        reason: tpl.reason,
        severity: tpl.severity,
        sourceLabel: tpl.sourceLabel,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "HIGH" ? -1 : 1;
    const order = { allergy: 0, condition: 1, medication: 2 };
    return order[a.factorType] - order[b.factorType];
  });
}
