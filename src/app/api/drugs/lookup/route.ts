import { NextResponse } from "next/server";
import { z } from "zod";
import { evaluateDrugSafety } from "@/lib/drug-rules";
import { getPatientById } from "@/lib/repositories/patients-repo";
import type { OpenFdaSummary } from "@/lib/types";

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

async function fetchOpenFdaLabel(drugQuery: string): Promise<OpenFdaSummary> {
  const safeTerm = drugQuery.replace(/[^a-zA-Z0-9\s-]/g, "").trim();
  if (!safeTerm) {
    return { status: "not_found" };
  }

  const encoded = encodeURIComponent(
    `openfda.generic_name:"${safeTerm}"+openfda.brand_name:"${safeTerm}"`
  );
  const url = `https://api.fda.gov/drug/label.json?search=${encoded}&limit=1`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      headers: { Accept: "application/json" },
    });

    if (response.status === 404) {
      return { status: "not_found" };
    }
    if (!response.ok) {
      return { status: "unavailable" };
    }

    const payload = (await response.json()) as {
      results?: Array<{
        openfda?: { brand_name?: string[]; generic_name?: string[] };
        warnings?: string[];
        warnings_and_cautions?: string[];
        boxed_warning?: string[];
      }>;
    };
    const first = payload.results?.[0];
    if (!first) {
      return { status: "not_found" };
    }

    const rawWarning = first.warnings?.[0] ?? first.warnings_and_cautions?.[0] ?? "";
    const rawBoxed = first.boxed_warning?.[0] ?? "";

    return {
      status: "matched",
      brandName: first.openfda?.brand_name?.[0],
      genericName: first.openfda?.generic_name?.[0],
      warningsSnippet: rawWarning ? rawWarning.slice(0, 320).trim() : undefined,
      boxedWarningSnippet: rawBoxed ? rawBoxed.slice(0, 260).trim() : undefined,
      sourceUrl: "https://open.fda.gov/apis/drug/label/",
    };
  } catch {
    return { status: "unavailable" };
  }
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

    if (patientId) {
      const { patient } = await getPatientById(patientId);
      if (patient) {
        profileContext = {
          allergies: patient.allergies,
          chronicConditions: patient.chronicConditions,
          medications: patient.medications,
        };
      }
    }

    const localResult = evaluateDrugSafety(query, profileContext);
    const openFda: OpenFdaSummary = includeOpenFda
      ? await fetchOpenFdaLabel(query)
      : { status: "skipped_offline" };

    return NextResponse.json({
      ...localResult,
      openFda,
    });
  } catch (error) {
    console.error("POST /api/drugs/lookup failed:", error);
    return NextResponse.json(
      { error: "Drug safety lookup failed." },
      { status: 500 }
    );
  }
}
