import { NextResponse } from "next/server";
import {
  listPatientVitals,
  syncVitalsBatch,
} from "@/lib/repositories/vitals-repo";
import { vitalsBatchSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get("patientId");
    if (!patientId) {
      return NextResponse.json(
        { error: "patientId query parameter is required." },
        { status: 400 }
      );
    }

    // Strict isolation: default is false (real clinical history); simulator explicitly asks for simulated=true.
    const isSimulated = searchParams.get("simulated") === "true";
    const { vitals, mode } = await listPatientVitals(patientId, {
      isSimulated,
      limit: 60,
    });

    return NextResponse.json({ vitals, isSimulated, mode });
  } catch (error) {
    console.error("GET /api/vitals/sync failed:", error);
    return NextResponse.json(
      { error: "Unable to retrieve vital readings." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = vitalsBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid vitals batch payload.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const summary = await syncVitalsBatch(parsed.data.readings);
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("POST /api/vitals/sync failed:", error);
    return NextResponse.json(
      { error: "Unable to sync vital logs." },
      { status: 500 }
    );
  }
}
