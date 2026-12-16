import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createClinicPass,
  listPassesAndAccessLogs,
} from "@/lib/repositories/clinic-pass-repo";
import { getPatientById } from "@/lib/repositories/patients-repo";

const createPassSchema = z.object({
  patientId: z.string().trim().min(1).max(80),
});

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

    const data = await listPassesAndAccessLogs(patientId);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/clinic-pass failed:", error);
    return NextResponse.json(
      { error: "Unable to load clinic passes." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createPassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid patientId is required." },
        { status: 400 }
      );
    }

    const { patient } = await getPatientById(parsed.data.patientId);
    if (!patient) {
      return NextResponse.json(
        { error: "Patient profile must be saved before generating a Clinic Pass." },
        { status: 404 }
      );
    }

    const { pass, token, mode } = await createClinicPass(parsed.data.patientId);
    // Zero PHI in passPath / QR URL: only the opaque high-entropy random token.
    const passPath = `/pass/${token}`;

    return NextResponse.json(
      {
        pass,
        token,
        passPath,
        mode,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/clinic-pass failed:", error);
    return NextResponse.json(
      { error: "Unable to generate Clinic Pass." },
      { status: 500 }
    );
  }
}
