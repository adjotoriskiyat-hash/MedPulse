import { NextResponse } from "next/server";
import {
  createPulseAlert,
  listPulseAlerts,
} from "@/lib/repositories/audit-alerts-repo";
import { pulseAlertCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get("patientId") ?? undefined;
    // Doctor simulator dashboard reads simulated=true; clinical history reads simulated=false.
    const simulatedParam = searchParams.get("simulated");
    const isSimulated = simulatedParam === "false" ? false : true;

    const { alerts, mode } = await listPulseAlerts({
      isSimulated,
      patientId,
    });
    return NextResponse.json({ alerts, isSimulated, mode });
  } catch (error) {
    console.error("GET /api/alerts failed:", error);
    return NextResponse.json(
      { error: "Unable to fetch alerts." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = pulseAlertCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid alert payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { alert, mode } = await createPulseAlert(parsed.data);
    return NextResponse.json({ alert, mode }, { status: 201 });
  } catch (error) {
    console.error("POST /api/alerts failed:", error);
    return NextResponse.json(
      { error: "Unable to record alert." },
      { status: 500 }
    );
  }
}
