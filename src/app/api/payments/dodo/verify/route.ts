import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { confirmBookingPayment } from "@/lib/bookings/orchestrator";
import { toCustomerBooking } from "@/lib/bookings/serialize";
import { getDodoCheckoutSession, getDodoPayment, isDodoLiveConfigured } from "@/lib/payments/dodo";
import { activatePassportPro } from "@/lib/payments/passport-pro";

const verifySchema = z.object({
  paymentId: z.string().min(4).optional(),
  sessionId: z.string().min(4).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!isDodoLiveConfigured()) {
      return NextResponse.json({ error: "Dodo Payments is not configured." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success || (!parsed.data.paymentId && !parsed.data.sessionId)) {
      return NextResponse.json(
        { error: "Provide paymentId or sessionId to verify Dodo payment." },
        { status: 400 }
      );
    }

    let paymentId = parsed.data.paymentId;
    if (!paymentId && parsed.data.sessionId) {
      const session = await getDodoCheckoutSession(parsed.data.sessionId);
      paymentId = session.payment_id ?? undefined;
    }

    if (!paymentId) {
      return NextResponse.json(
        { error: "Payment is still pending or was not completed." },
        { status: 402 }
      );
    }

    const payment = await getDodoPayment(paymentId);
    if (payment.status !== "succeeded") {
      return NextResponse.json(
        { error: `Payment status is "${payment.status}".`, status: payment.status },
        { status: 402 }
      );
    }

    if (payment.metadata?.userId && payment.metadata.userId !== user.id) {
      return NextResponse.json({ error: "Payment does not belong to current user." }, { status: 403 });
    }

    const kind = payment.metadata?.type;
    if (kind === "PASSPORT_PRO") {
      if (payment.currency !== "INR" || payment.total_amount < 29900) {
        return NextResponse.json(
          { error: "Payment amount does not match ₹299 Passport Pro plan." },
          { status: 400 }
        );
      }
      const pro = await activatePassportPro(user.id, payment.payment_id);
      return NextResponse.json({
        type: "PASSPORT_PRO",
        ...pro,
        message: pro.alreadyPro
          ? "Passport Pro membership verified and active!"
          : "Payment verified! Passport Pro + 250 bonus points unlocked.",
      });
    }

    if (kind === "BOOKING_BUNDLE" && payment.metadata?.bookingIds) {
      // One payment for a whole plan: confirm every stop, and say which (if any) could not be
      const ids = payment.metadata.bookingIds.split(",").filter(Boolean);
      const bookings = [];
      const errors: Array<{ bookingId: string; error: string }> = [];
      for (const bookingId of ids) {
        try {
          const result = await confirmBookingPayment({
            bookingId,
            userId: user.id,
            gateway: "DODO_LIVE",
            dodoPaymentId: payment.payment_id,
            dodoSessionId: parsed.data.sessionId,
          });
          bookings.push(toCustomerBooking(result.booking));
        } catch (err) {
          errors.push({ bookingId, error: err instanceof Error ? err.message : "Could not confirm this stop." });
        }
      }
      if (bookings.length === 0) {
        return NextResponse.json({ type: "BOOKING_BUNDLE", error: errors[0]?.error ?? "Could not confirm this plan.", errors }, { status: 400 });
      }
      return NextResponse.json({ type: "BOOKING_BUNDLE", bookings, errors });
    }

    if (kind === "BOOKING" && payment.metadata?.bookingId) {
      const result = await confirmBookingPayment({
        bookingId: payment.metadata.bookingId,
        userId: user.id,
        gateway: "DODO_LIVE",
        dodoPaymentId: payment.payment_id,
        dodoSessionId: parsed.data.sessionId,
      });
      return NextResponse.json({
        type: "BOOKING",
        ...result,
        booking: toCustomerBooking(result.booking),
      });
    }

    return NextResponse.json(
      { error: "Unrecognized Freezme payment metadata on Dodo transaction." },
      { status: 400 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to verify Dodo payment.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
