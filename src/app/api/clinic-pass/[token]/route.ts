import { NextResponse } from "next/server";
import {
  getStageOneEmergencyStrip,
  revokeClinicPass,
} from "@/lib/repositories/clinic-pass-repo";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const result = await getStageOneEmergencyStrip(token);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }
    return NextResponse.json(result.data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("GET /api/clinic-pass/[token] failed:", error);
    return NextResponse.json(
      { error: "Unable to load Clinic Pass." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token: passId } = await context.params;
    const result = await revokeClinicPass(passId);
    if (!result.ok) {
      return NextResponse.json(
        { error: "Clinic Pass not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ pass: result.pass });
  } catch (error) {
    console.error("DELETE /api/clinic-pass/[token] failed:", error);
    return NextResponse.json(
      { error: "Unable to revoke Clinic Pass." },
      { status: 500 }
    );
  }
}
