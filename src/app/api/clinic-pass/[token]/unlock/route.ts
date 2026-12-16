import { NextResponse } from "next/server";
import { z } from "zod";
import { unlockStageTwoWithPin } from "@/lib/repositories/clinic-pass-repo";

const unlockSchema = z.object({
  pin: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit PIN"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = await request.json();
    const parsed = unlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid 4-digit PIN." },
        { status: 400 }
      );
    }

    const result = await unlockStageTwoWithPin(token, parsed.data.pin);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          retryAfterSeconds: result.retryAfterSeconds,
          remainingAttempts: result.remainingAttempts,
        },
        {
          status: result.status,
          headers: result.retryAfterSeconds
            ? { "Retry-After": String(result.retryAfterSeconds), "Cache-Control": "no-store" }
            : { "Cache-Control": "no-store" },
        }
      );
    }

    return NextResponse.json(result.data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("POST /api/clinic-pass/[token]/unlock failed:", error);
    return NextResponse.json(
      { error: "Unable to verify PIN." },
      { status: 500 }
    );
  }
}
