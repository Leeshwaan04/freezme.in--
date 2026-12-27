import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { CrewPaymentError, startCrewSeatCheckout } from "@/lib/crews/payments";
import type { CrewCheckoutResponse, CrewErrorResponse } from "@/lib/crews/types";

/** Step 13 of /join: hold the seat and open Dodo's checkout for it. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const rl = checkRateLimit({ req, routeKey: "crews-checkout", limit: 10, windowMs: 10 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json<CrewErrorResponse>({ error: "Please sign in.", code: "AUTH_REQUIRED" }, { status: 401 });
    }
    const { id } = await context.params;
    const profile = await prisma.crewProfile.findUnique({ where: { userId: user.id }, select: { firstName: true } });
    const { checkoutUrl } = await startCrewSeatCheckout({
      seatId: id,
      userId: user.id,
      email: user.email,
      name: profile?.firstName || user.name || user.email,
      origin: new URL(req.url).origin,
    });
    return NextResponse.json<CrewCheckoutResponse>({ checkoutUrl });
  } catch (error) {
    if (error instanceof CrewPaymentError) {
      return NextResponse.json<CrewErrorResponse>({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("Crew seat checkout failed:", error);
    return NextResponse.json<CrewErrorResponse>(
      { error: "We couldn\u2019t open the payment just now. Please try again.", code: "PAYMENTS_UNAVAILABLE" },
      { status: 500 }
    );
  }
}
