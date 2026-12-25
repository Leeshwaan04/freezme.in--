import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { initiateBookingHold } from "@/lib/bookings/orchestrator";
import { toCustomerBooking } from "@/lib/bookings/serialize";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const initiateSchema = z.object({
  idempotencyKey: z.string().min(6).max(120),
  slotId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  couponCode: z.string().max(40).optional(),
  redeemPassportPoints: z.number().int().min(0).max(50000).optional(),
  guestNotes: z.string().max(300).optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "booking-initiate", limit: 25, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to reserve a slot." },
        { status: 401 }
      );
    }

    const headerKey = req.headers.get("Idempotency-Key");
    const body = await req.json();
    const parsed = initiateSchema.safeParse({
      ...body,
      idempotencyKey: body.idempotencyKey || headerKey,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid booking request.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await initiateBookingHold({
      ...parsed.data,
      userId: user.id,
    });

    if (!result.idempotentReplay) {
      void recordAnalyticsEvent({
        eventName: "CHECKOUT_HOLD_RESERVED",
        path: "/api/bookings/initiate",
        userId: user.id,
        meta: {
          bookingId: result.booking.id,
          experienceId: result.booking.experienceId,
          totalPaidInr: result.booking.totalPaidInr,
        },
      });
    }

    return NextResponse.json(
      { ...result, booking: toCustomerBooking(result.booking) },
      { status: result.idempotentReplay ? 200 : 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initiate booking hold.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
