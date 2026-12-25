import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  DodoPricingError,
  assertShowsTruePrice,
  createDodoCheckoutSession,
  getDodoProduct,
  isDodoLiveConfigured,
} from "@/lib/payments/dodo";
import {
  CheckoutUnavailableError,
  MAX_BOOKINGS_PER_CHECKOUT,
  startDodoBookingCheckout,
  startDodoBookingsCheckout,
} from "@/lib/payments/dodo-booking";

const PASSPORT_PRO_PAISE = 29900;
const UNAVAILABLE = "Online payments are temporarily unavailable. Please try again in a few minutes.";
import { confirmBookingPayment } from "@/lib/bookings/orchestrator";
import { toCustomerBooking } from "@/lib/bookings/serialize";

const checkoutSchema = z.object({
  purpose: z.enum(["BOOKING", "BOOKING_BUNDLE", "PASSPORT_PRO"]),
  bookingId: z.string().optional(),
  /** BOOKING_BUNDLE: every held stop of a plan, paid in one checkout */
  bookingIds: z.array(z.string().min(1)).min(1).max(MAX_BOOKINGS_PER_CHECKOUT).optional(),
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
        { error: "Online payments are temporarily unavailable. Please try again soon." },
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
      // The page says ₹299: only open checkout if Dodo will charge exactly that, GST included
      try {
        assertShowsTruePrice(await getDodoProduct(productId), PASSPORT_PRO_PAISE);
      } catch (err) {
        console.error("[payments] Passport Pro checkout refused:", err instanceof Error ? err.message : err);
        return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
      }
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

    if (parsed.data.purpose === "BOOKING_BUNDLE") {
      const ids = [...new Set(parsed.data.bookingIds ?? [])];
      if (ids.length === 0) {
        return NextResponse.json({ error: "bookingIds is required." }, { status: 400 });
      }
      const holds = await prisma.booking.findMany({ where: { id: { in: ids }, userId: user.id } });
      if (holds.length !== ids.length) {
        return NextResponse.json({ error: "Some of these bookings could not be found." }, { status: 404 });
      }
      const blocked = holds.find((b) => b.status !== "HOLD_RESERVED" || b.holdExpiresAt < new Date());
      if (blocked) {
        return NextResponse.json(
          {
            error:
              blocked.status === "CONFIRMED"
                ? `${blocked.freezmeBookingCode} is already paid. Refresh My Bookings.`
                : "Your 10-minute hold has expired. Please hold the plan again.",
          },
          { status: 400 }
        );
      }

      // Stops fully covered by a coupon need no payment; confirm those now and charge for the rest
      const free = holds.filter((b) => b.totalPaidInr === 0);
      const confirmedFree = [];
      for (const b of free) {
        const done = await confirmBookingPayment({ bookingId: b.id, userId: user.id, gateway: "DODO_LIVE" });
        confirmedFree.push(toCustomerBooking(done.booking));
      }
      const toPay = ids.filter((id) => !free.some((b) => b.id === id));
      if (toPay.length === 0) {
        return NextResponse.json({ zeroPayConfirmed: true, bookings: confirmedFree });
      }
      const session = await startDodoBookingsCheckout({
        bookingIds: toPay,
        userId: user.id,
        customerName: user.name,
        customerEmail: user.email,
        returnUrl: `${origin}/bookings`,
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
        { error: booking.status === "CONFIRMED" ? "This booking is already paid." : "This hold is no longer active. Please pick the slot again." },
        { status: 400 }
      );
    }
    if (booking.holdExpiresAt < new Date()) {
      return NextResponse.json(
        { error: "Your 10-minute hold has expired. Please pick the slot again." },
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
        booking: toCustomerBooking(confirmed.booking),
        earnedPoints: confirmed.earnedPoints,
      });
    }

    const session = await startDodoBookingCheckout({
      bookingId: booking.id,
      userId: user.id,
      customerName: user.name,
      customerEmail: user.email,
      returnUrl: `${origin}/bookings`,
    });

    return NextResponse.json(session);
  } catch (error) {
    if (error instanceof CheckoutUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof DodoPricingError) {
      console.error("[payments] Checkout refused:", error.message);
      return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
    }
    console.error("[payments] Checkout failed:", error);
    return NextResponse.json({ error: UNAVAILABLE }, { status: 500 });
  }
}
