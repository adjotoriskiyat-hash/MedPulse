import { NextResponse } from "next/server";
import { z } from "zod";
import { revokeClinicPass } from "@/lib/repositories/clinic-pass-repo";

const revokeSchema = z.object({
  passId: z.string().trim().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = revokeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "passId is required." },
        { status: 400 }
      );
    }

    const result = await revokeClinicPass(parsed.data.passId);
    if (!result.ok) {
      return NextResponse.json(
        { error: "Clinic Pass not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ pass: result.pass });
  } catch (error) {
    console.error("POST /api/clinic-pass/revoke failed:", error);
    return NextResponse.json(
      { error: "Unable to revoke Clinic Pass." },
      { status: 500 }
    );
  }
}
