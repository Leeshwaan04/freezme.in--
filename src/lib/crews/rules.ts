/**
 * The rules for paying for a crew seat, kept free of database and network code so they can be
 * tested on their own and shared by the API routes, the webhook and the daily job.
 */
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_INR } from "@/lib/crews/pricing";

/** A picked Saturday's place is kept this long while the person pays: a little longer than the checkout. */
export const CREW_HOLD_MINUTES = 20;

/** How long the Dodo checkout stays open (Dodo's minimum is 15 minutes). */
export const CREW_CHECKOUT_MINUTES = 15;

/** ₹1,499 in paise, the unit Dodo reports amounts in. */
export const CREW_SEAT_PRICE_PAISE = CREW_SEAT_PRICE_INR * 100;

/** Marks a Dodo payment as being for a crew seat. */
export const CREW_PAYMENT_KIND = "CREW_SEAT";

export function holdUntil(now: Date = new Date()): Date {
  return new Date(now.getTime() + CREW_HOLD_MINUTES * 60 * 1000);
}

/** Whether a seat takes one of the Saturday's places right now. */
export function isHoldingSeat(seat: { status: string; holdExpiresAt: Date | null }, now: Date = new Date()): boolean {
  if (seat.status === "REQUESTED" || seat.status === "CONFIRMED") return true;
  return seat.status === "HELD" && seat.holdExpiresAt !== null && seat.holdExpiresAt.getTime() > now.getTime();
}

/** Freeing a paid seat at least 48 hours before the Saturday starts refunds it in full. */
export function refundDueOnCancel(startsAt: Date, now: Date = new Date()): boolean {
  return startsAt.getTime() - now.getTime() >= CREW_REFUND_CUTOFF_HOURS * 60 * 60 * 1000;
}

export type CrewPaymentCheck =
  | { ok: true; seatId: string; userId: string }
  | { ok: false; reason: "not_crew" }
  | { ok: false; reason: "pending" | "failed"; seatId: string; userId: string; status: string }
  | { ok: false; reason: "wrong_amount"; seatId: string; userId: string; detail: string };

/**
 * Reads a payment as Dodo reports it and says whether it pays for a crew seat in full.
 * Only "succeeded" counts; anything still moving is "pending", anything else "failed".
 */
export function checkCrewPaymentRecord(record: {
  status: string;
  total_amount: number;
  currency: string;
  metadata?: Record<string, string> | null;
}): CrewPaymentCheck {
  const meta = record.metadata ?? {};
  if (meta.type !== CREW_PAYMENT_KIND || !meta.seatId || !meta.userId) return { ok: false, reason: "not_crew" };
  const ids = { seatId: meta.seatId, userId: meta.userId };
  if (record.status !== "succeeded") {
    const pending = ["processing", "requires_customer_action", "requires_merchant_action", "requires_payment_method", "requires_confirmation", "requires_capture", "partially_captured"].includes(record.status);
    return { ok: false, reason: pending ? "pending" : "failed", status: record.status, ...ids };
  }
  if (record.currency !== "INR" || record.total_amount < CREW_SEAT_PRICE_PAISE) {
    return { ok: false, reason: "wrong_amount", detail: `${record.total_amount} ${record.currency}`, ...ids };
  }
  return { ok: true, ...ids };
}
