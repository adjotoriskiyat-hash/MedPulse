import { NextResponse } from "next/server";
import { z } from "zod";
import {
  evaluateDrugSafety,
  NO_CONFLICT_DISCLAIMER,
  resolveDrugAlias,
} from "@/lib/drug-rules";
import {
  mergeDrugConflicts,
  screenOpenFdaLabelAgainstPatient,
  type OpenFdaLabelRecord,
} from "@/lib/openfda-screen";
import { getPatientById } from "@/lib/repositories/patients-repo";
import type { DrugConflict, OpenFdaSummary } from "@/lib/types";

const lookupSchema = z.object({
  query: z.string().trim().min(1, "Enter a medication name").max(120),
  patientId: z.string().trim().optional(),
  patientSnapshot: z
    .object({
      allergies: z.array(z.string()).default([]),
      chronicConditions: z.array(z.string()).default([]),
      medications: z
        .array(
          z.object({
            name: z.string(),
            dosage: z.string().default(""),
            frequency: z.string().default(""),
          })
        )
        .default([]),
    })
    .optional(),
  includeOpenFda: z.boolean().default(true),
});

async function queryOpenFdaTerm(term: string): Promise<{
  status: "matched" | "not_found" | "unavailable";
  record?: OpenFdaLabelRecord;
}> {
  const safeTerm = term.replace(/[^a-zA-Z0-9\s-]/g, "").trim();
  if (!safeTerm) return { status: "not_found" };

  const quoted = encodeURIComponent(`"${safeTerm}"`);
  const searchClause = [
    `openfda.generic_name:${quoted}`,
    `openfda.brand_name:${quoted}`,
    `openfda.substance_name:${quoted}`,
  ].join("+OR+");
  const url = `https://api.fda.gov/drug/label.json?search=${searchClause}&limit=1`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/json" },
    });
    if (response.status === 404) return { status: "not_found" };
    if (!response.ok) return { status: "unavailable" };

    const payload = (await response.json()) as { results?: OpenFdaLabelRecord[] };
    const first = payload.results?.[0];
    if (!first) return { status: "not_found" };
    return { status: "matched", record: first };
  } catch {
    return { status: "unavailable" };
  }
}

async function fetchAndScreenOpenFda(
  rawQuery: string,
  resolvedQuery: string,
  patientContext: {
    allergies: string[];
    chronicConditions: string[];
    medications: { name: string; dosage: string; frequency: string }[];
  }
): Promise<{ summary: OpenFdaSummary; conflicts: DrugConflict[] }> {
  const candidates = Array.from(
    new Set([resolvedQuery, rawQuery, resolvedQuery.split(" ")[0]].filter(Boolean))
  );

  let lastStatus: "not_found" | "unavailable" = "not_found";

  for (const term of candidates) {
    const result = await queryOpenFdaTerm(term);
    if (result.status === "matched" && result.record) {
      const record = result.record;
      const conflicts = screenOpenFdaLabelAgainstPatient(
        record,
        rawQuery,
        patientContext
      );
      const rawWarning =
        record.warnings?.[0] ?? record.warnings_and_cautions?.[0] ?? "";
      const rawBoxed = record.boxed_warning?.[0] ?? "";

      return {
        conflicts,
        summary: {
          status: "matched",
          resolvedQuery: term,
          brandName: record.openfda?.brand_name?.[0],
          genericName: record.openfda?.generic_name?.[0],
          pharmClasses: record.openfda?.pharm_class_epc?.slice(0, 3),
          warningsSnippet: rawWarning ? rawWarning.slice(0, 320).trim() : undefined,
          boxedWarningSnippet: rawBoxed ? rawBoxed.slice(0, 260).trim() : undefined,
          matchedConflictCount: conflicts.length,
          sourceUrl: "https://open.fda.gov/apis/drug/label/",
        },
      };
    }
    if (result.status === "unavailable") {
      lastStatus = "unavailable";
      break;
    }
  }

  return {
    conflicts: [],
    summary: { status: lastStatus, resolvedQuery },
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid medication name." },
        { status: 400 }
      );
    }

    const { query, patientId, patientSnapshot, includeOpenFda } = parsed.data;
    let profileContext = patientSnapshot ?? {
      allergies: [],
      chronicConditions: [],
      medications: [],
    };

    if (!patientSnapshot && patientId) {
      const { patient } = await getPatientById(patientId);
      if (patient) {
        profileContext = {
          allergies: patient.allergies,
          chronicConditions: patient.chronicConditions,
          medications: patient.medications,
        };
      }
    }

    const { resolved } = resolveDrugAlias(query);
    const localResult = evaluateDrugSafety(query, profileContext);

    let openFdaSummary: OpenFdaSummary = { status: "skipped_offline" };
    let openFdaConflicts: DrugConflict[] = [];

    if (includeOpenFda) {
      const fda = await fetchAndScreenOpenFda(query, resolved, profileContext);
      openFdaSummary = fda.summary;
      openFdaConflicts = fda.conflicts;
    }

    const mergedConflicts = mergeDrugConflicts(
      localResult.conflicts,
      openFdaConflicts
    );

    return NextResponse.json({
      query: localResult.query,
      resolvedQuery: localResult.resolvedQuery,
      hasConflicts: mergedConflicts.length > 0,
      conflicts: mergedConflicts,
      disclaimer: NO_CONFLICT_DISCLAIMER,
      checkedAt: localResult.checkedAt,
      openFda: openFdaSummary,
    });
  } catch (error) {
    console.error("POST /api/drugs/lookup failed:", error);
    return NextResponse.json(
      { error: "Drug safety lookup failed." },
      { status: 500 }
    );
  }
}
