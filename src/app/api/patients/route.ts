import { NextResponse } from "next/server";
import { createDemoPatientById, isDemoPatientId } from "@/lib/demo-patient";
import {
  createOrSeedPatient,
  deleteCustomPatientById,
  getPatientById,
  listPatients,
  updatePatientWithOptimisticConcurrency,
} from "@/lib/repositories/patients-repo";
import { patientProfileSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get("patientId");

    if (patientId) {
      const { patient, mode } = await getPatientById(patientId);
      if (!patient) {
        return NextResponse.json(
          { error: "Patient profile not found.", mode },
          { status: 404 }
        );
      }
      return NextResponse.json({ patient, mode });
    }

    const { patients, mode } = await listPatients();
    return NextResponse.json({ patients, mode });
  } catch (error) {
    console.error("GET /api/patients failed:", error);
    return NextResponse.json(
      { error: "Unable to load patient profiles." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;

    if (body.loadDemo === true) {
      const presetId = typeof body.presetId === "string" ? body.presetId : undefined;
      const demo = createDemoPatientById(presetId);
      const { patient, mode } = await createOrSeedPatient(
        demo,
        Boolean(body.reset)
      );
      return NextResponse.json({ patient, mode }, { status: 201 });
    }

    const parsed = patientProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid patient profile payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { patient, mode } = await createOrSeedPatient({
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ patient, mode }, { status: 201 });
  } catch (error) {
    console.error("POST /api/patients failed:", error);
    return NextResponse.json(
      { error: "Unable to create patient profile." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const parsed = patientProfileSchema.safeParse(body);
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
      { error: "Patient profile not found.", mode: result.mode },
      { status: 404 }
    );
  } catch (error) {
    console.error("PUT /api/patients failed:", error);
    return NextResponse.json(
      { error: "Unable to update patient profile." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get("patientId")?.trim() ?? "";
    if (!patientId) {
      return NextResponse.json(
        { error: "patientId query parameter is required." },
        { status: 400 }
      );
    }
    if (isDemoPatientId(patientId)) {
      return NextResponse.json(
        { error: "Built-in demo profiles cannot be deleted." },
        { status: 400 }
      );
    }

    const { deleted, mode } = await deleteCustomPatientById(patientId);
    return NextResponse.json({ deleted, patientId, mode });
  } catch (error) {
    console.error("DELETE /api/patients failed:", error);
    return NextResponse.json(
      { error: "Unable to delete custom patient profile." },
      { status: 500 }
    );
  }
}
