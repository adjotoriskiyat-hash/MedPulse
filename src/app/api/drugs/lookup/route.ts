import https from "node:https";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  evaluateDrugSafety,
  NO_CONFLICT_DISCLAIMER,
  resolveDrugAlias,
} from "@/lib/drug-rules";
import {
  buildOpenFdaSearchClause,
  cleanFdaText,
  mergeDrugConflicts,
  screenOpenFdaLabelAgainstPatient,
  selectBestOpenFdaLabel,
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

function trimCleanSnippet(raw: string, maxLength: number): string | undefined {
  const cleaned = cleanFdaText(raw);
  if (!cleaned) return undefined;
  if (cleaned.length <= maxLength) return cleaned;
  const cut = cleaned.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim();
}

export const runtime = "nodejs";

const OPENFDA_TIMEOUT_MS = 8000;
const OPENFDA_HEADERS = {
  Accept: "application/json",
  "User-Agent": "PulsePass/1.0 (+https://open.fda.gov)",
};

function httpsGetJson(
  url: string,
  timeoutMs = OPENFDA_TIMEOUT_MS,
  redirectsLeft = 2
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const req = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: OPENFDA_HEADERS,
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        const location = res.headers.location;
        if (
          statusCode >= 300 &&
          statusCode < 400 &&
          location &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(location, url).toString();
          httpsGetJson(nextUrl, timeoutMs, redirectsLeft - 1).then(
            (result) => finish(() => resolve(result)),
            (err) => finish(() => reject(err))
          );
          return;
        }

        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        res.on("end", () => {
          finish(() =>
            resolve({
              statusCode,
              body: Buffer.concat(chunks).toString("utf8"),
            })
          );
        });
        res.on("error", (err) => finish(() => reject(err)));
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`OpenFDA request timed out after ${timeoutMs}ms`));
    });
    req.on("error", (err) => finish(() => reject(err)));
  });
}

async function queryOpenFdaTerm(term: string): Promise<{
  status: "matched" | "not_found" | "unavailable";
  record?: OpenFdaLabelRecord;
}> {
  const searchClause = buildOpenFdaSearchClause(term);
  if (!searchClause) return { status: "not_found" };

  const url = `https://api.fda.gov/drug/label.json?search=${searchClause}&limit=5`;

  try {
    const { statusCode, body } = await httpsGetJson(url, OPENFDA_TIMEOUT_MS);
    if (statusCode === 404) return { status: "not_found" };
    if (statusCode < 200 || statusCode >= 300) {
      console.warn(
        `[OpenFDA] HTTP ${statusCode} for "${term}" (marking unavailable)`
      );
      return { status: "unavailable" };
    }

    const payload = JSON.parse(body) as { results?: OpenFdaLabelRecord[] };
    const selected = selectBestOpenFdaLabel(payload.results ?? [], term);
    if (!selected) return { status: "not_found" };
    return { status: "matched", record: selected };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[OpenFDA] Lookup failed for "${term}": ${message}`);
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
        record.warnings?.[0] ??
        record.warnings_and_cautions?.[0] ??
        record.precautions?.[0] ??
        record.ask_a_doctor?.[0] ??
        "";
      const rawBoxed = record.boxed_warning?.[0] ?? "";

      return {
        conflicts,
        summary: {
          status: "matched",
          resolvedQuery: term,
          brandName: record.openfda?.brand_name?.[0],
          genericName: record.openfda?.generic_name?.[0],
          pharmClasses: record.openfda?.pharm_class_epc?.slice(0, 3),
          warningsSnippet: trimCleanSnippet(rawWarning, 300),
          boxedWarningSnippet: trimCleanSnippet(rawBoxed, 240),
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
