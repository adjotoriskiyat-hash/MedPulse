import { NextResponse } from "next/server";
import {
  getPatientById,
  updatePatientWithOptimisticConcurrency,
} from "@/lib/repositories/patients-repo";
import { patientProfileSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { patient, mode } = await getPatientById(id);
    if (!patient) {
      return NextResponse.json(
        { error: "Patient profile not found.", mode },
        { status: 404 }
      );
    }
    return NextResponse.json({ patient, mode });
  } catch (error) {
    console.error("GET /api/patients/[id] failed:", error);
    return NextResponse.json(
      { error: "Unable to load patient profile." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = patientProfileSchema.safeParse({ ...body, patientId: id });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid patient profile update.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const incoming = {
      ...parsed.data,
      updatedAt: parsed.data.updatedAt ?? new Date().toISOString(),
    };

    const result = await updatePatientWithOptimisticConcurrency(incoming);
    if (result.ok) {
      return NextResponse.json({ patient: result.patient, mode: result.mode });
    }
    if (result.conflict) {
      const { passPin: _omittedPin, ...clientWithoutPin } = incoming;
      void _omittedPin;
      return NextResponse.json(
        {
          error: "VERSION_CONFLICT",
          message:
            "A newer version of this patient vault exists on the server. Choose which version to keep.",
          serverPatient: result.serverPatient,
          clientPatient: clientWithoutPin,
          mode: result.mode,
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Patient profile not found." },
      { status: 404 }
    );
  } catch (error) {
    console.error("PUT /api/patients/[id] failed:", error);
    return NextResponse.json(
      { error: "Unable to update patient profile." },
      { status: 500 }
    );
  }
}
