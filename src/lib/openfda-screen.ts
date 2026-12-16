import {
  normalisePatientFactors,
  resolveDrugAlias,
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
    product_type?: string[];
    route?: string[];
  };
  indications_and_usage?: string[];
  purpose?: string[];
  contraindications?: string[];
  boxed_warning?: string[];
  do_not_use?: string[];
  warnings?: string[];
  warnings_and_cautions?: string[];
  precautions?: string[];
  general_precautions?: string[];
  use_in_specific_populations?: string[];
  pregnancy?: string[];
  ask_a_doctor?: string[];
  ask_a_doctor_or_pharmacist?: string[];
  when_using?: string[];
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
    id: "PRECAUTIONS",
    label: "OpenFDA Drug Label — Precautions",
    severity: "MODERATE",
    getText: (r) =>
      [...(r.precautions ?? []), ...(r.general_precautions ?? [])].join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "SPECIFIC_POPULATIONS",
    label: "OpenFDA Drug Label — Specific Populations",
    severity: "MODERATE",
    getText: (r) =>
      [...(r.use_in_specific_populations ?? []), ...(r.pregnancy ?? [])].join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "ASK_A_DOCTOR",
    label: "OpenFDA Drug Label — Ask a Doctor",
    severity: "MODERATE",
    getText: (r) =>
      [...(r.ask_a_doctor ?? []), ...(r.ask_a_doctor_or_pharmacist ?? [])].join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "WHEN_USING",
    label: "OpenFDA Drug Label — When Using This Product",
    severity: "MODERATE",
    getText: (r) => (r.when_using ?? []).join(" "),
    allowedTypes: ["allergy", "condition", "medication"],
  },
  {
    id: "DRUG_INTERACTIONS",
    label: "OpenFDA Drug Label — Drug Interactions",
    severity: "MODERATE",
    getText: (r) => (r.drug_interactions ?? []).join(" "),
    allowedTypes: ["medication"],
  },
];

const SHORT_ALLOWED_TOKENS = new Set(["copd", "ckd", "gerd", "htn", "chf"]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const CROSS_REFERENCE_SENTENCE_PATTERN =
  /\b(?:(?:refer\s+to|see)\s+(?:the\s+)?(?:contraindications|prescribing\s+information|package\s+inserts?)|corresponding\s+prescribing\s+information|warnings\s+and\s+precautions\s+sections?)\b/i;

const GENERIC_SYMPTOM_LIST_PATTERN =
  /\b(?:hypersensitivity|allergic)\s+reactions?\s+(?:may\s+)?include\b/i;

function getContainingSentence(text: string, index: number): string {
  const before = text.slice(0, index);
  const startBreak = Math.max(
    before.lastIndexOf(". "),
    before.lastIndexOf("; "),
    before.lastIndexOf("! "),
    before.lastIndexOf("? ")
  );
  const start = startBreak >= 0 ? startBreak + 2 : 0;
  const after = text.slice(index);
  const endRel = after.search(/[.;!?](?:\s|$)/);
  const end = endRel >= 0 ? index + endRel + 1 : text.length;
  return text.slice(start, end);
}

function findSynonymMatch(
  text: string,
  synonyms: string[],
  factorType?: NormalisedFactor["factorType"]
): { term: string; index: number; length: number } | null {
  for (const rawTerm of synonyms) {
    const term = rawTerm.trim().toLowerCase();
    if (!term) continue;
    if (term.length < 4 && !SHORT_ALLOWED_TOKENS.has(term)) continue;

    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (factorType) {
        const sentence = getContainingSentence(text, match.index);
        if (CROSS_REFERENCE_SENTENCE_PATTERN.test(sentence)) continue;
        if (
          factorType === "condition" &&
          GENERIC_SYMPTOM_LIST_PATTERN.test(sentence)
        ) {
          continue;
        }
      }
      return { term, index: match.index, length: match[0].length };
    }
  }
  return null;
}

const INDICATION_CUE_PATTERN =
  /\b(indicated\s+for|treatment\s+of|treatment\s+or\s+prevention|prevention\s+of|relief\s+of|maintenance\s+treatment|temporarily\s+relieves|reliever|prophylaxis\s+of|management\s+of)\b/i;

const NEGATED_INDICATION_PATTERN =
  /\b(not\s+indicated|limitations?\s+of\s+use|contraindicated|do\s+not\s+use|should\s+not\s+be\s+used)\b/i;

export function cleanFdaText(rawText: string): string {
  return rawText
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\[\s*see\s+[^\]]+\]/gi, " ")
    .replace(/\(\s*\d+(?:\.\d+)*\s*\)/g, " ")
    .replace(/\.{3,}/g, " ")
    .replace(/[•▪■●]/g, "; ")
    .replace(
      /^(?:\d+(?:\.\d+)*\s+)?(?:CONTRAINDICATIONS|BOXED WARNING|WARNINGS AND PRECAUTIONS|WARNINGS|GENERAL PRECAUTIONS|PRECAUTIONS|USE IN SPECIFIC POPULATIONS|PREGNANCY|ASK A DOCTOR OR PHARMACIST|ASK A DOCTOR|WHEN USING THIS PRODUCT|WHEN USING|DRUG INTERACTIONS|INDICATIONS AND USAGE)\s*:?\s*/i,
      ""
    )
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractReadableExcerpt(
  rawText: string,
  matchIndex: number,
  matchLength: number,
  maxLength = 260
): string {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";

  const safeIndex = Math.min(Math.max(0, matchIndex), Math.max(0, cleaned.length - 1));

  // Walk backwards up to 220 chars to find a clean sentence start; snap to word boundary otherwise.
  const lookbackStart = Math.max(0, safeIndex - 220);
  const beforeSlice = cleaned.slice(lookbackStart, safeIndex);
  const lastBreak = Math.max(
    beforeSlice.lastIndexOf(". "),
    beforeSlice.lastIndexOf("! "),
    beforeSlice.lastIndexOf("? "),
    beforeSlice.lastIndexOf("; ")
  );

  let start: number;
  if (lastBreak >= 0) {
    start = lookbackStart + lastBreak + 2;
  } else if (lookbackStart === 0) {
    start = 0;
  } else {
    const nextSpace = cleaned.indexOf(" ", lookbackStart);
    start = nextSpace >= 0 && nextSpace < safeIndex ? nextSpace + 1 : lookbackStart;
  }

  // Ensure the matched token is comfortably inside the window even for very long sentences.
  if (safeIndex + matchLength - start > maxLength - 30) {
    const tightStart = Math.max(0, safeIndex - 80);
    const nextSpace = cleaned.indexOf(" ", tightStart);
    start =
      tightStart === 0
        ? 0
        : nextSpace >= 0 && nextSpace < safeIndex
          ? nextSpace + 1
          : tightStart;
  }

  // Walk forwards to end of 1-2 complete sentences (never truncating mid-word).
  const rawEnd = Math.min(cleaned.length, start + maxLength);
  const windowText = cleaned.slice(start, rawEnd);
  const matchEndInWindow = Math.max(0, safeIndex + matchLength - start);

  let end = rawEnd;
  const firstPeriod = windowText.indexOf(". ", matchEndInWindow);
  if (firstPeriod >= matchEndInWindow && firstPeriod < maxLength - 8) {
    end = start + firstPeriod + 1;
    // Include a brief second sentence if the first sentence is very short.
    if (end - start < 95) {
      const secondPeriod = windowText.indexOf(". ", firstPeriod + 2);
      if (secondPeriod > firstPeriod && secondPeriod < maxLength - 8) {
        end = start + secondPeriod + 1;
      }
    }
  } else if (windowText.endsWith(".") && rawEnd === cleaned.length) {
    end = rawEnd;
  } else if (rawEnd < cleaned.length) {
    const lastSpace = windowText.lastIndexOf(" ");
    if (lastSpace > matchEndInWindow) {
      end = start + lastSpace;
    }
  }

  const slice = cleaned.slice(start, end).trim().replace(/^[,;:\-]\s*/, "");
  const prefix = start > 0 ? "…" : "";
  const suffix = end < cleaned.length && !/[.!?]$/.test(slice) ? "…" : "";
  return `${prefix}${slice}${suffix}`;
}

function isSameDrugAsMedicationFactor(
  label: OpenFdaLabelRecord,
  drugQuery: string,
  factor: NormalisedFactor
): boolean {
  if (factor.factorType !== "medication") return false;
  const resolved = resolveDrugAlias(drugQuery).resolved;
  const identityText = cleanFdaText(
    [
      drugQuery,
      resolved,
      ...(label.openfda?.generic_name ?? []),
      ...(label.openfda?.brand_name ?? []),
      ...(label.openfda?.substance_name ?? []),
    ].join(" ")
  );
  if (!identityText) return false;
  return Boolean(findSynonymMatch(identityText, factor.synonyms));
}

function isDrugIndicatedForCondition(
  label: OpenFdaLabelRecord,
  factor: NormalisedFactor
): boolean {
  if (factor.factorType !== "condition") return false;
  const rawIndications = [
    ...(label.indications_and_usage ?? []),
    ...(label.purpose ?? []),
  ].join(" ");
  const cleaned = cleanFdaText(rawIndications);
  if (!cleaned) return false;

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const hasGlobalCue = INDICATION_CUE_PATTERN.test(cleaned);
  for (const sentence of sentences) {
    if (NEGATED_INDICATION_PATTERN.test(sentence)) continue;
    const hit = findSynonymMatch(sentence, factor.synonyms);
    if (hit && (INDICATION_CUE_PATTERN.test(sentence) || hasGlobalCue)) {
      return true;
    }
  }
  return false;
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
    const cleaned = cleanFdaText(rawText);
    if (cleaned.length < 8) continue;

    for (const factor of factors) {
      if (!section.allowedTypes.includes(factor.factorType)) continue;
      if (isSameDrugAsMedicationFactor(label, drugQuery, factor)) continue;
      if (
        section.id !== "BOXED_WARNING" &&
        isDrugIndicatedForCondition(label, factor)
      ) {
        continue;
      }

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

      const hit = findSynonymMatch(cleaned, factor.synonyms, factor.factorType);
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

/**
 * Builds an OpenFDA `search=` clause that handles both single-word drugs and
 * multi-word generics (e.g. "amoxicillin clavulanate" matching "AMOXICILLIN AND CLAVULANATE POTASSIUM").
 */
export function buildOpenFdaSearchClause(term: string): string | null {
  const tokens = term
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const fields = [
    "openfda.generic_name",
    "openfda.brand_name",
    "openfda.substance_name",
  ];

  if (tokens.length === 1) {
    const quoted = encodeURIComponent(`"${tokens[0]}"`);
    return fields.map((f) => `${f}:${quoted}`).join("+OR+");
  }

  return fields
    .map(
      (f) =>
        `(${tokens
          .map((t) => `${f}:${encodeURIComponent(`"${t}"`)}`)
          .join("+AND+")})`
    )
    .join("+OR+");
}

/**
 * Picks the most clinically relevant OpenFDA label from a small candidate batch,
 * preferring single-ingredient exact matches over unrelated combo products and
 * favouring labels with structured contraindications / pharmacologic classes.
 */
export function selectBestOpenFdaLabel(
  records: OpenFdaLabelRecord[],
  term: string
): OpenFdaLabelRecord | undefined {
  const queryTokens = term
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  let best: OpenFdaLabelRecord | undefined;
  let bestScore = -Infinity;

  for (const record of records) {
    let score = 0;
    const generic = (record.openfda?.generic_name?.[0] ?? "").toLowerCase();
    const brand = (record.openfda?.brand_name?.[0] ?? "").toLowerCase();
    const productType = (record.openfda?.product_type?.[0] ?? "").toUpperCase();
    const routes = (record.openfda?.route ?? []).join(" ").toUpperCase();

    if (queryTokens.length === 1) {
      const looksLikeCombo = generic.includes(",") || /\band\b/.test(generic);
      if (generic === queryTokens[0] || brand === queryTokens[0]) {
        score += 12;
      } else if (generic.startsWith(queryTokens[0]) && !looksLikeCombo) {
        score += 9;
      } else if (!looksLikeCombo && generic.includes(queryTokens[0])) {
        score += 6;
      } else if (looksLikeCombo) {
        score -= 8;
      }
    } else if (queryTokens.every((t) => generic.includes(t))) {
      score += 10;
    }

    if (record.contraindications?.length) score += 4;
    if (record.openfda?.pharm_class_epc?.length) score += 3;
    if (record.boxed_warning?.length) score += 2;
    if (record.precautions?.length || record.general_precautions?.length) score += 2;
    if (record.warnings_and_cautions?.length) score += 2;
    if (record.ask_a_doctor?.length || record.ask_a_doctor_or_pharmacist?.length) score += 2;
    if (record.use_in_specific_populations?.length || record.pregnancy?.length) score += 1;
    if (record.warnings?.length) score += 1;
    if (productType.includes("PRESCRIPTION")) score += 2;
    if (routes.includes("ORAL") || routes.includes("RESPIRATORY")) score += 1;

    if (score > bestScore) {
      bestScore = score;
      best = record;
    }
  }

  return best ?? records[0];
}
