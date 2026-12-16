import { NextResponse } from "next/server";
import { z } from "zod";
import { acknowledgePulseAlert } from "@/lib/repositories/audit-alerts-repo";

const ackSchema = z.object({
  acknowledgedBy: z.string().trim().min(1).max(120).default("Responder"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => ({}));
    const parsed = ackSchema.safeParse(rawBody);
    const acknowledgedBy = parsed.success ? parsed.data.acknowledgedBy : "Responder";

    const result = await acknowledgePulseAlert(id, acknowledgedBy);
    if (!result.ok) {
      return NextResponse.json(
        { error: "Alert not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ alert: result.alert });
  } catch (error) {
    console.error("POST /api/alerts/[id]/ack failed:", error);
    return NextResponse.json(
      { error: "Unable to acknowledge alert." },
      { status: 500 }
    );
  }
}
