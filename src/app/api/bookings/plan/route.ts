import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { holdPlanStops, PlanHoldError } from "@/lib/bookings/plan";
import { toCustomerBooking } from "@/lib/bookings/serialize";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { MAX_BOOKINGS_PER_CHECKOUT } from "@/lib/payments/dodo-booking";

const planSchema = z.object({
  idempotencyKey: z.string().min(6).max(100),
  stops: z
    .array(z.object({ slotId: z.string().min(1), quantity: z.number().int().min(1).max(20) }))
    .min(1)
    .max(MAX_BOOKINGS_PER_CHECKOUT),
  couponCode: z.string().max(40).optional(),
});

/** Holds seats for every bookable stop of a plan, to be paid for in one checkout. */
export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "booking-plan", limit: 15, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to hold your seats." }, { status: 401 });
    }

    const parsed = planSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid plan booking request." }, { status: 400 });
    }

    const bookings = await holdPlanStops({ ...parsed.data, userId: user.id });

    void recordAnalyticsEvent({
      eventName: "PLAN_HOLD_RESERVED",
      path: "/api/bookings/plan",
      userId: user.id,
      meta: {
        stops: bookings.length,
        totalPaidInr: bookings.reduce((sum, b) => sum + b.totalPaidInr, 0),
      },
    });

    return NextResponse.json({ bookings: bookings.map(toCustomerBooking) }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanHoldError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[bookings] Plan hold failed:", error);
    return NextResponse.json({ error: "Could not hold seats for this plan. Please try again." }, { status: 500 });
  }
}
