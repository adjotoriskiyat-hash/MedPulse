import { NextResponse } from "next/server";
import {
  createClinicianOverrideAudit,
  listAuditEvents,
} from "@/lib/repositories/audit-alerts-repo";
import { auditOverrideSchema } from "@/lib/validation";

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
    const events = await listAuditEvents(patientId);
    return NextResponse.json({ events });
  } catch (error) {
    console.error("GET /api/audit-events failed:", error);
    return NextResponse.json(
      { error: "Unable to fetch audit events." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = auditOverrideSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Clinician name, role, and written reason are required.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { event, mode } = await createClinicianOverrideAudit(parsed.data);
    return NextResponse.json({ event, mode }, { status: 201 });
  } catch (error) {
    console.error("POST /api/audit-events failed:", error);
    return NextResponse.json(
      { error: "Unable to record clinician override." },
      { status: 500 }
    );
  }
}
