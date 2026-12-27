import { NextResponse } from "next/server";
import { verifyDodoWebhookSignature } from "@/lib/payments/dodo";
import { confirmBookingPayment } from "@/lib/bookings/orchestrator";
import { activatePassportPro } from "@/lib/payments/passport-pro";
import { CrewPaymentError, applyCrewRefundEvent, confirmCrewSeatPayment } from "@/lib/crews/payments";
import { CREW_PAYMENT_KIND } from "@/lib/crews/rules";

interface DodoWebhookEvent {
  type?: string;
  data?: {
    payment_id?: string;
    refund_id?: string;
    status?: string;
    total_amount?: number;
    currency?: string;
    metadata?: Record<string, string>;
  };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const webhookId = req.headers.get("webhook-id");
    const webhookTimestamp = req.headers.get("webhook-timestamp");
    const webhookSignature = req.headers.get("webhook-signature");

    const valid = verifyDodoWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
    });

    if (!valid) {
      return NextResponse.json({ error: "Invalid Dodo webhook signature." }, { status: 401 });
    }

    const event = JSON.parse(rawBody) as DodoWebhookEvent;
    if (event.type === "payment.succeeded" && event.data?.payment_id) {
      const meta = event.data.metadata ?? {};
      if (meta.type === CREW_PAYMENT_KIND) {
        // Checks the payment with Dodo before confirming the seat. Unexpected failures answer 500 so Dodo retries.
        await confirmCrewSeatPayment({ paymentId: event.data.payment_id }).catch((err) => {
          if (err instanceof CrewPaymentError) {
            console.error("Webhook crew seat payment refused:", err.message);
            return;
          }
          throw err;
        });
      } else if (meta.type === "BOOKING" && meta.bookingId && meta.userId) {
        await confirmBookingPayment({
          bookingId: meta.bookingId,
          userId: meta.userId,
          gateway: "DODO_LIVE",
          dodoPaymentId: event.data.payment_id,
        }).catch((err) => {
          console.error("Webhook booking confirmation error:", err);
        });
      } else if (meta.type === "BOOKING_BUNDLE" && meta.bookingIds && meta.userId) {
        // One payment for a whole plan: confirm each stop (each confirmation re-checks the payment)
        for (const bookingId of meta.bookingIds.split(",").filter(Boolean)) {
          await confirmBookingPayment({
            bookingId,
            userId: meta.userId,
            gateway: "DODO_LIVE",
            dodoPaymentId: event.data.payment_id,
          }).catch((err) => {
            console.error(`Webhook plan booking confirmation error (${bookingId}):`, err);
          });
        }
      } else if (
        meta.type === "PASSPORT_PRO" &&
        meta.userId &&
        event.data.currency === "INR" &&
        (event.data.total_amount ?? 0) >= 29900
      ) {
        await activatePassportPro(meta.userId, event.data.payment_id).catch((err) => {
          console.error("Webhook Passport Pro activation error:", err);
        });
      }
    }

    if ((event.type === "refund.succeeded" || event.type === "refund.failed") && event.data?.payment_id) {
      await applyCrewRefundEvent({
        paymentId: event.data.payment_id,
        refundId: event.data.refund_id,
        succeeded: event.type === "refund.succeeded",
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Dodo webhook handling failed:", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
