import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createDodoCheckoutSession, isDodoLiveConfigured } from "@/lib/payments/dodo";
import { confirmBookingPayment } from "@/lib/bookings/orchestrator";

const checkoutSchema = z.object({
  purpose: z.enum(["BOOKING", "PASSPORT_PRO"]),
  bookingId: z.string().optional(),
});

async function resolveOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL?.trim()) {
    return process.env.NEXT_PUBLIC_SITE_URL.trim().replace(/\/+$/, "");
  }
  const h = await headers();
  const host = h.get("host") || "freezme.in";
  const proto = h.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!isDodoLiveConfigured()) {
      return NextResponse.json(
        { error: "Dodo Payments live keys are not configured in this environment." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid Dodo checkout payload." }, { status: 400 });
    }

    const origin = await resolveOrigin();

    if (parsed.data.purpose === "PASSPORT_PRO") {
      const productId = process.env.DODO_PRODUCT_PASSPORT_PRO!.trim();
      const session = await createDodoCheckoutSession({
        productId,
        quantity: 1,
        customerName: user.name,
        customerEmail: user.email,
        returnUrl: `${origin}/passport`,
        metadata: {
          type: "PASSPORT_PRO",
          userId: user.id,
        },
      });
      return NextResponse.json(session);
    }

    if (!parsed.data.bookingId) {
      return NextResponse.json({ error: "bookingId is required." }, { status: 400 });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: parsed.data.bookingId, userId: user.id },
      include: { experience: true },
    });
    if (!booking) {
      return NextResponse.json({ error: "Booking hold not found." }, { status: 404 });
    }
    if (booking.status !== "HOLD_RESERVED") {
      return NextResponse.json(
        { error: `Booking is in status ${booking.status} and cannot start checkout.` },
        { status: 400 }
      );
    }
    if (booking.holdExpiresAt < new Date()) {
      return NextResponse.json(
        { error: "Booking hold expired (10 minute limit exceeded). Reserve a fresh slot." },
        { status: 400 }
      );
    }

    // If covered 100% by Passport points / coupon, confirm cleanly without charging ₹0
    if (booking.totalPaidInr === 0) {
      const confirmed = await confirmBookingPayment({
        bookingId: booking.id,
        userId: user.id,
        gateway: "DODO_LIVE",
      });
      return NextResponse.json({
        zeroPayConfirmed: true,
        booking: confirmed.booking,
        earnedPoints: confirmed.earnedPoints,
      });
    }

    const unitProductId = process.env.DODO_PRODUCT_BOOKING_UNIT!.trim();
    const session = await createDodoCheckoutSession({
      productId: unitProductId,
      quantity: booking.totalPaidInr,
      customerName: user.name,
      customerEmail: user.email,
      returnUrl: `${origin}/bookings`,
      metadata: {
        type: "BOOKING",
        bookingId: booking.id,
        userId: user.id,
        freezmeBookingCode: booking.freezmeBookingCode,
        experienceTitle: booking.experience.title.slice(0, 80),
      },
    });

    await prisma.paymentTransaction.updateMany({
      where: { bookingId: booking.id, status: "PENDING" },
      data: {
        gateway: "DODO_LIVE",
        gatewayOrderId: session.sessionId,
      },
    });

    return NextResponse.json(session);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initialize Dodo checkout.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
