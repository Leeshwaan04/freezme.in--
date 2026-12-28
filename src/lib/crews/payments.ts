/**
 * Paying for a crew seat with Dodo Payments.
 *
 * Picking a Saturday holds a place for CREW_HOLD_MINUTES. The person pays on Dodo's hosted checkout
 * (open for CREW_CHECKOUT_MINUTES); the seat is confirmed when Dodo's signed webhook arrives or when
 * they come back and we check the payment with Dodo, whichever is first. Both paths run
 * confirmCrewSeatPayment, which is safe to run twice.
 *
 * No refund goes out on its own. A payment that can't get a place, or a paid seat freed at least 48
 * hours ahead, becomes a refund request (REFUND_REQUESTED) that an admin approves or declines on the
 * admin crews page. Only an approval sends the refund to Dodo.
 */
import { CrewPaymentStatus, CrewSeatStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { isE2ETestMode } from "@/lib/security/mode";
import {
  DodoPricingError,
  assertShowsTruePrice,
  createDodoCheckoutSession,
  createDodoRefund,
  getDodoCheckoutSession,
  getDodoPayment,
  getDodoProduct,
  type DodoPaymentRecord,
} from "@/lib/payments/dodo";
import { CREW_SEAT_PRICE_INR } from "@/lib/crews/pricing";
import { getLegalDetails } from "@/lib/legal";
import {
  CREW_CHECKOUT_MINUTES,
  CREW_PAYMENT_KIND,
  CREW_SEAT_PRICE_PAISE,
  checkCrewPaymentRecord,
  holdUntil,
  isHoldingSeat,
  refundDueOnCancel,
} from "@/lib/crews/rules";
import {
  crewSeatPaidEmailHtml,
  crewSeatRefundEmailHtml,
  crewSeatUnpaidEmailHtml,
  holdingSeatWhere,
  openSlotWhere,
  toSeatView,
  type CrewRefundWhy,
} from "@/lib/crews/server";
import { formatCrewTime, type CrewErrorResponse, type CrewPaymentOutcome } from "@/lib/crews/types";

export class CrewPaymentError extends Error {
  constructor(
    readonly status: number,
    readonly code: NonNullable<CrewErrorResponse["code"]>,
    message: string
  ) {
    super(message);
    this.name = "CrewPaymentError";
  }
}

const UNAVAILABLE = "Online payment isn\u2019t available just now. Please try again in a few minutes.";
const E2E_PAID = "e2e_pay_";
const E2E_FAILED = "e2e_fail_";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in").replace(/\/$/, "");
}

/** Seats can be paid for: Dodo is set up with the crew seat product (or the local test stand-in is on). */
export function isCrewPaymentConfigured(): boolean {
  if (isE2ETestMode()) return true;
  return Boolean(process.env.DODO_PAYMENTS_API_KEY?.trim() && process.env.DODO_PRODUCT_CREW_SEAT?.trim());
}

/**
 * Opens a Dodo checkout for one of the person's seats. Holds (or holds again) the place first, so a
 * Saturday is never sold past its places. `origin` is where Dodo sends the person back to.
 */
export async function startCrewSeatCheckout(params: {
  seatId: string;
  userId: string;
  email: string;
  name: string;
  origin: string;
}): Promise<{ checkoutUrl: string }> {
  if (!isCrewPaymentConfigured()) throw new CrewPaymentError(503, "PAYMENTS_UNAVAILABLE", UNAVAILABLE);
  const now = new Date();

  const seat = await prisma.$transaction(async (tx) => {
    const found = await tx.crewSeat.findFirst({ where: { id: params.seatId, userId: params.userId }, include: { slot: true } });
    if (!found) throw new CrewPaymentError(404, "NOT_FOUND", "We couldn\u2019t find that seat.");
    if (found.status === CrewSeatStatus.CONFIRMED || found.status === CrewSeatStatus.ATTENDED || found.status === CrewSeatStatus.NO_SHOW) {
      throw new CrewPaymentError(409, "ALREADY_PAID", "This seat is already paid for.");
    }
    if (found.slot.startsAt <= now) {
      throw new CrewPaymentError(409, "SLOT_CLOSED", "That Saturday has already started.");
    }
    if (!isHoldingSeat(found, now)) {
      // The hold ran out or the seat was freed: take a place again only if sign-ups are open and one is left
      const slot = await tx.crewSlot.findFirst({ where: { id: found.slotId, ...openSlotWhere(now) } });
      if (!slot) {
        throw new CrewPaymentError(409, "SLOT_CLOSED", "Sign-ups for that Saturday have closed. Pick another, or join the list for the next one.");
      }
      const taken = await tx.crewSeat.count({ where: { slotId: slot.id, id: { not: found.id }, ...holdingSeatWhere(now) } });
      if (taken >= slot.seats) {
        throw new CrewPaymentError(409, "SLOT_FULL", "That Saturday just filled up. Pick another, or join the list for the next one.");
      }
    }
    return tx.crewSeat.update({
      where: { id: found.id },
      data: { status: CrewSeatStatus.HELD, holdExpiresAt: holdUntil(now), holdReminderSentAt: null },
    });
  });

  const returnPath = `/join?seat=${encodeURIComponent(seat.id)}`;

  if (isE2ETestMode()) {
    // Local test stand-in for Dodo: the payment "succeeds" and the browser comes straight back
    const paymentId = `${E2E_PAID}${seat.id}_${now.getTime()}`;
    await prisma.crewPayment.create({
      data: { seatId: seat.id, userId: params.userId, checkoutSessionId: `e2e_cs_${seat.id}_${now.getTime()}`, paymentId, amountInr: CREW_SEAT_PRICE_INR },
    });
    return { checkoutUrl: `${returnPath}&payment_id=${encodeURIComponent(paymentId)}&status=succeeded` };
  }

  try {
    const productId = process.env.DODO_PRODUCT_CREW_SEAT!.trim();
    // Never take a payment for anything but the price the site shows, GST included
    assertShowsTruePrice(await getDodoProduct(productId), CREW_SEAT_PRICE_PAISE);
    const session = await createDodoCheckoutSession({
      productId,
      quantity: 1,
      customerName: params.name,
      customerEmail: params.email,
      returnUrl: `${params.origin}${returnPath}`,
      metadata: { type: CREW_PAYMENT_KIND, seatId: seat.id, userId: params.userId, slotId: seat.slotId },
      sessionExpiresInMinutes: CREW_CHECKOUT_MINUTES,
    });
    await prisma.crewPayment.create({
      data: { seatId: seat.id, userId: params.userId, checkoutSessionId: session.sessionId, amountInr: CREW_SEAT_PRICE_INR },
    });
    return { checkoutUrl: session.checkoutUrl };
  } catch (err) {
    if (err instanceof DodoPricingError) console.error("[crews] Refusing seat checkout:", err.message);
    else console.error("[crews] Dodo seat checkout failed:", err);
    throw new CrewPaymentError(503, "PAYMENTS_UNAVAILABLE", UNAVAILABLE);
  }
}

/** Dodo's record of a payment, or the local test stand-in's. */
async function fetchPaymentRecord(paymentId: string): Promise<DodoPaymentRecord> {
  if (isE2ETestMode() && (paymentId.startsWith(E2E_PAID) || paymentId.startsWith(E2E_FAILED))) {
    const seatId = paymentId.slice(paymentId.startsWith(E2E_PAID) ? E2E_PAID.length : E2E_FAILED.length).split("_")[0];
    const seat = await prisma.crewSeat.findUnique({ where: { id: seatId } });
    if (!seat) throw new CrewPaymentError(404, "NOT_FOUND", "We couldn\u2019t find that payment.");
    return {
      payment_id: paymentId,
      status: paymentId.startsWith(E2E_PAID) ? "succeeded" : "failed",
      total_amount: CREW_SEAT_PRICE_PAISE,
      currency: "INR",
      metadata: { type: CREW_PAYMENT_KIND, seatId: seat.id, userId: seat.userId },
    };
  }
  return getDodoPayment(paymentId);
}

/** The payment behind the person's most recent checkout for this seat, if Dodo has one yet. */
export async function latestPaymentIdForSeat(seatId: string): Promise<string | null> {
  const latest = await prisma.crewPayment.findFirst({ where: { seatId }, orderBy: { createdAt: "desc" } });
  if (!latest) return null;
  if (latest.paymentId) return latest.paymentId;
  if (!latest.checkoutSessionId || isE2ETestMode()) return null;
  const session = await getDodoCheckoutSession(latest.checkoutSessionId);
  return session.payment_id ?? null;
}

type Settled =
  | { kind: "confirmed"; paymentRowId: string }
  | { kind: "already"; confirmed: boolean }
  | { kind: "refund"; paymentRowId: string };

/**
 * Settles one Dodo payment for a crew seat: confirms the seat if it still has its place (or a place
 * is free), otherwise refunds the payment in full. Safe to call again for the same payment.
 */
export async function confirmCrewSeatPayment(params: {
  paymentId: string;
  /** When the person is checking their own payment: it must be theirs, for this seat. */
  userId?: string;
  seatId?: string;
}): Promise<{ outcome: CrewPaymentOutcome; seatId: string | null; emailSent: boolean }> {
  const record = await fetchPaymentRecord(params.paymentId);
  const check = checkCrewPaymentRecord(record);
  if (!check.ok && check.reason === "not_crew") {
    throw new CrewPaymentError(400, "NOT_FOUND", "That payment isn\u2019t for a crew seat.");
  }
  if ((params.userId && check.userId !== params.userId) || (params.seatId && check.seatId !== params.seatId)) {
    throw new CrewPaymentError(403, "NOT_FOUND", "That payment isn\u2019t for this seat.");
  }
  if (!check.ok) {
    if (check.reason === "wrong_amount") {
      console.error(`[crews] Payment ${record.payment_id} for seat ${check.seatId} has the wrong amount: ${check.detail}`);
      return { outcome: "failed", seatId: check.seatId, emailSent: false };
    }
    return { outcome: check.reason, seatId: check.seatId, emailSent: false };
  }

  const now = new Date();
  const settle = () =>
    prisma.$transaction(async (tx): Promise<Settled> => {
      const seat = await tx.crewSeat.findUnique({ where: { id: check.seatId }, include: { slot: true } });
      if (!seat) throw new CrewPaymentError(404, "NOT_FOUND", "We couldn\u2019t find that seat.");

      let payment = await tx.crewPayment.findUnique({ where: { paymentId: record.payment_id } });
      if (!payment) {
        const open = await tx.crewPayment.findFirst({
          where: { seatId: seat.id, status: CrewPaymentStatus.PENDING, paymentId: null },
          orderBy: { createdAt: "desc" },
        });
        payment = open
          ? await tx.crewPayment.update({ where: { id: open.id }, data: { paymentId: record.payment_id } })
          : await tx.crewPayment.create({
              data: { seatId: seat.id, userId: seat.userId, paymentId: record.payment_id, amountInr: Math.round(record.total_amount / 100) },
            });
      }
      if (payment.status !== CrewPaymentStatus.PENDING) {
        return { kind: "already", confirmed: payment.status === CrewPaymentStatus.PAID && seat.status === CrewSeatStatus.CONFIRMED };
      }

      await tx.crewPayment.update({ where: { id: payment.id }, data: { status: CrewPaymentStatus.PAID, paidAt: now } });

      const alreadySeated =
        seat.status === CrewSeatStatus.CONFIRMED || seat.status === CrewSeatStatus.ATTENDED || seat.status === CrewSeatStatus.NO_SHOW;
      let place = false;
      if (!alreadySeated && seat.slot.startsAt > now) {
        if (isHoldingSeat(seat, now)) place = true;
        else {
          const taken = await tx.crewSeat.count({ where: { slotId: seat.slotId, id: { not: seat.id }, ...holdingSeatWhere(now) } });
          place = taken < seat.slot.seats;
        }
      }
      if (place) {
        await tx.crewSeat.update({ where: { id: seat.id }, data: { status: CrewSeatStatus.CONFIRMED, holdExpiresAt: null } });
        return { kind: "confirmed", paymentRowId: payment.id };
      }
      if (!alreadySeated) {
        await tx.crewSeat.update({ where: { id: seat.id }, data: { status: CrewSeatStatus.CANCELLED, holdExpiresAt: null } });
      }
      return { kind: "refund", paymentRowId: payment.id };
    });

  let settled: Settled;
  try {
    settled = await settle();
  } catch (err) {
    // The webhook and the person's own check raced to record the same payment: read it again
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") settled = await settle();
    else throw err;
  }

  if (settled.kind === "already") {
    return { outcome: settled.confirmed ? "confirmed" : "not_placed", seatId: check.seatId, emailSent: false };
  }

  if (settled.kind === "confirmed") {
    void recordAnalyticsEvent({ eventName: "CREW_SEAT_PAID", path: "/crews/payment", userId: check.userId });
    const emailSent = await emailAboutSeat(check.seatId, (ctx) => ({
      subject: `Your seat is confirmed: ${ctx.whenLabel}`,
      html: crewSeatPaidEmailHtml({ ...ctx, siteUrl: siteUrl(), paymentId: record.payment_id }),
    }));
    return { outcome: "confirmed", seatId: check.seatId, emailSent };
  }

  if (await requestCrewRefund(settled.paymentRowId, "no_place")) {
    void recordAnalyticsEvent({ eventName: "CREW_REFUND_REQUESTED", path: "/crews/payment", userId: check.userId, meta: { why: "no_place" } });
    await emailRefund(check.seatId, "no_place", "requested");
  }
  return { outcome: "not_placed", seatId: check.seatId, emailSent: false };
}

const REFUND_REASON: Record<CrewRefundWhy, string> = {
  cancelled: "Seat freed from the crew page at least 48 hours before the Saturday.",
  no_place: "The payment arrived after the Saturday had filled up.",
  by_us: "Refunded in full by Freezme: we couldn't place them, or the Saturday was cancelled or moved.",
};

/** Which of the refund cases a stored reason is. */
export function refundWhyOf(reason: string | null): CrewRefundWhy {
  return (Object.keys(REFUND_REASON) as CrewRefundWhy[]).find((why) => REFUND_REASON[why] === reason) ?? "by_us";
}

/**
 * Marks a payment as due for a full refund, for an admin to approve. False if it wasn't in one of
 * `from` (normally just PAID; the team may also refund one it declined before).
 */
async function requestCrewRefund(
  paymentRowId: string,
  why: CrewRefundWhy,
  from: CrewPaymentStatus[] = [CrewPaymentStatus.PAID]
): Promise<boolean> {
  const claimed = await prisma.crewPayment.updateMany({
    where: { id: paymentRowId, status: { in: from }, paymentId: { not: null } },
    data: { status: CrewPaymentStatus.REFUND_REQUESTED, refundReason: REFUND_REASON[why], refundRequestedAt: new Date() },
  });
  return claimed.count > 0;
}

/**
 * An admin approves a refund request: the full amount goes back through Dodo. Claims the request
 * first, so a double click or two admins at once never refund twice. "already" when it was decided.
 */
export async function approveCrewRefund(params: { paymentRowId: string; adminEmail: string }): Promise<"started" | "failed" | "already"> {
  const claimed = await prisma.crewPayment.updateMany({
    where: { id: params.paymentRowId, status: CrewPaymentStatus.REFUND_REQUESTED, paymentId: { not: null } },
    data: { status: CrewPaymentStatus.REFUND_PENDING, refundDecidedAt: new Date(), refundDecidedBy: params.adminEmail },
  });
  if (claimed.count === 0) return "already";
  const row = await prisma.crewPayment.findUnique({ where: { id: params.paymentRowId } });
  if (!row?.paymentId) throw new Error(`Crew payment ${params.paymentRowId} not found.`);

  const status = await sendRefundToDodo({ id: row.id, paymentId: row.paymentId, reason: row.refundReason ?? REFUND_REASON.by_us });
  if (status === CrewPaymentStatus.REFUND_FAILED) return "failed";
  const why = refundWhyOf(row.refundReason);
  void recordAnalyticsEvent({ eventName: "CREW_SEAT_REFUNDED", path: "/api/admin/crews", userId: row.userId, meta: { why } });
  await emailRefund(row.seatId, why, "started");
  return "started";
}

/** An admin declines a refund request: the money stays paid, and the person is told. */
export async function declineCrewRefund(params: { paymentRowId: string; adminEmail: string }): Promise<"declined" | "already"> {
  const claimed = await prisma.crewPayment.updateMany({
    where: { id: params.paymentRowId, status: CrewPaymentStatus.REFUND_REQUESTED },
    data: { status: CrewPaymentStatus.REFUND_DECLINED, refundDecidedAt: new Date(), refundDecidedBy: params.adminEmail },
  });
  if (claimed.count === 0) return "already";
  const row = await prisma.crewPayment.findUnique({ where: { id: params.paymentRowId } });
  if (row) {
    void recordAnalyticsEvent({ eventName: "CREW_REFUND_DECLINED", path: "/api/admin/crews", userId: row.userId });
    await emailRefund(row.seatId, refundWhyOf(row.refundReason), "declined");
  }
  return "declined";
}

/** Sends an approved, already-claimed refund to Dodo and records what Dodo said. */
async function sendRefundToDodo(row: { id: string; paymentId: string; reason: string }): Promise<CrewPaymentStatus> {
  if (isE2ETestMode() && row.paymentId.startsWith(E2E_PAID)) {
    await prisma.crewPayment.update({
      where: { id: row.id },
      data: { status: CrewPaymentStatus.REFUNDED, refundId: `e2e_ref_${row.id}`, refundedAt: new Date() },
    });
    return CrewPaymentStatus.REFUNDED;
  }

  try {
    const refund = await createDodoRefund({ paymentId: row.paymentId, reason: row.reason });
    const status =
      refund.status === "succeeded"
        ? CrewPaymentStatus.REFUNDED
        : refund.status === "failed"
          ? CrewPaymentStatus.REFUND_FAILED
          : CrewPaymentStatus.REFUND_PENDING;
    await prisma.crewPayment.update({
      where: { id: row.id },
      data: { status, refundId: refund.refund_id, refundedAt: status === CrewPaymentStatus.REFUNDED ? new Date() : null },
    });
    return status;
  } catch (err) {
    // Shown on the admin page as "refund failed" so someone can refund it by hand
    console.error(`[crews] Refund failed for payment ${row.paymentId}:`, err);
    await prisma.crewPayment.update({ where: { id: row.id }, data: { status: CrewPaymentStatus.REFUND_FAILED } });
    return CrewPaymentStatus.REFUND_FAILED;
  }
}

/** Dodo's refund.succeeded / refund.failed webhooks settle refunds that were still pending. */
export async function applyCrewRefundEvent(params: { paymentId: string; refundId?: string; succeeded: boolean }): Promise<boolean> {
  const row = await prisma.crewPayment.findUnique({ where: { paymentId: params.paymentId } });
  if (!row) return false;
  if (row.status === CrewPaymentStatus.REFUNDED) return true;
  await prisma.crewPayment.update({
    where: { id: row.id },
    data: params.succeeded
      ? { status: CrewPaymentStatus.REFUNDED, refundedAt: new Date(), ...(params.refundId ? { refundId: params.refundId } : {}) }
      : { status: CrewPaymentStatus.REFUND_FAILED, ...(params.refundId ? { refundId: params.refundId } : {}) },
  });
  return true;
}

/**
 * "I can't make it": frees the seat for someone else. A paid seat freed at least 48 hours before
 * the Saturday gets a full refund request for an admin to approve; later than that, it doesn't.
 */
export async function freeCrewSeat(params: { seatId: string; userId: string }): Promise<"requested" | "too_late" | "none"> {
  const now = new Date();
  const seat = await prisma.crewSeat.findFirst({
    where: { id: params.seatId, userId: params.userId },
    include: { slot: true, payments: true },
  });
  if (!seat) throw new CrewPaymentError(404, "NOT_FOUND", "We couldn\u2019t find that seat.");
  if (seat.slot.startsAt <= now) throw new CrewPaymentError(409, "SLOT_CLOSED", "This crew has already started.");

  const active = seat.status === CrewSeatStatus.REQUESTED || seat.status === CrewSeatStatus.HELD || seat.status === CrewSeatStatus.CONFIRMED;
  if (!active) return "none";
  await prisma.crewSeat.update({ where: { id: seat.id }, data: { status: CrewSeatStatus.CANCELLED, holdExpiresAt: null } });
  void recordAnalyticsEvent({ eventName: "CREW_SEAT_CANCELLED", path: "/api/crews/seats/cancel", userId: params.userId });

  const paid = seat.payments.find((p) => p.status === CrewPaymentStatus.PAID);
  if (seat.status !== CrewSeatStatus.CONFIRMED || !paid) return "none";
  if (!refundDueOnCancel(seat.slot.startsAt, now)) return "too_late";

  if (!(await requestCrewRefund(paid.id, "cancelled"))) return "none";
  void recordAnalyticsEvent({ eventName: "CREW_REFUND_REQUESTED", path: "/api/crews/seats/cancel", userId: params.userId, meta: { why: "cancelled" } });
  await emailRefund(seat.id, "cancelled", "requested");
  return "requested";
}

/**
 * The team's own full refund, from the admin page: we couldn't place the person in a crew, or we
 * cancelled or moved the Saturday. The admin pressing it is the approval: frees the seat and
 * refunds whatever was paid (or approves a request already waiting).
 */
export async function refundSeatByTeam(params: { seatId: string; adminEmail: string }): Promise<"started" | "failed" | "none"> {
  const seat = await prisma.crewSeat.findUnique({ where: { id: params.seatId }, include: { payments: true } });
  if (!seat) throw new CrewPaymentError(404, "NOT_FOUND", "Seat not found.");
  await prisma.crewSeat.update({ where: { id: seat.id }, data: { status: CrewSeatStatus.CANCELLED, holdExpiresAt: null } });

  const paid = seat.payments.find((p) => p.status === CrewPaymentStatus.PAID || p.status === CrewPaymentStatus.REFUND_DECLINED);
  if (paid) await requestCrewRefund(paid.id, "by_us", [CrewPaymentStatus.PAID, CrewPaymentStatus.REFUND_DECLINED]);
  const waiting = paid ?? seat.payments.find((p) => p.status === CrewPaymentStatus.REFUND_REQUESTED);
  if (!waiting) return "none";
  const result = await approveCrewRefund({ paymentRowId: waiting.id, adminEmail: params.adminEmail });
  return result === "already" ? "none" : result;
}

/** Refund requests waiting for an admin, oldest first, with who and which Saturday. */
export async function listCrewRefundRequests(limit = 100) {
  const rows = await prisma.crewPayment.findMany({
    where: { status: CrewPaymentStatus.REFUND_REQUESTED },
    include: { seat: { include: { slot: true, user: { select: { email: true, crewProfile: { select: { firstName: true, phone: true } } } } } } },
    orderBy: { refundRequestedAt: "asc" },
    take: limit,
  });
  return rows.map((row) => {
    const view = toSeatView(row.seat, 0);
    return {
      paymentRowId: row.id,
      paymentId: row.paymentId,
      amountInr: row.amountInr,
      why: refundWhyOf(row.refundReason),
      reason: row.refundReason,
      requestedAt: (row.refundRequestedAt ?? row.updatedAt).toISOString(),
      paidAt: row.paidAt?.toISOString() ?? null,
      email: row.seat.user.email,
      firstName: row.seat.user.crewProfile?.firstName ?? null,
      phone: row.seat.user.crewProfile?.phone ?? null,
      slot: view.slot,
    };
  });
}

/** One email to the seat's owner about their refund. */
function emailRefund(seatId: string, why: CrewRefundWhy, stage: "requested" | "started" | "declined"): Promise<boolean> {
  const subject =
    stage === "requested"
      ? why === "no_place"
        ? "We couldn\u2019t keep your seat: your refund is with our team"
        : "Your seat is freed: your refund is with our team"
      : stage === "started"
        ? "Your refund is on its way"
        : "About your refund";
  return emailAboutSeat(seatId, (ctx) => ({
    subject,
    html: crewSeatRefundEmailHtml({ ...ctx, why, stage, supportEmail: getLegalDetails().supportEmail }),
  }));
}

/**
 * Daily safety net: one email to people whose held seat wasn't paid for in time, while the
 * Saturday still takes sign-ups and has a place left.
 */
export async function remindUnpaidHolds(limit = 200): Promise<number> {
  const now = new Date();
  const lapsed = await prisma.crewSeat.findMany({
    where: {
      status: CrewSeatStatus.HELD,
      holdExpiresAt: { lt: now, gt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) },
      holdReminderSentAt: null,
      slot: openSlotWhere(now),
    },
    include: { slot: true },
    take: limit,
  });
  let sent = 0;
  for (const seat of lapsed) {
    await prisma.crewSeat.update({ where: { id: seat.id }, data: { holdReminderSentAt: now } });
    const taken = await prisma.crewSeat.count({ where: { slotId: seat.slotId, ...holdingSeatWhere(now) } });
    if (taken >= seat.slot.seats) continue;
    const ok = await emailAboutSeat(seat.id, (ctx) => ({
      subject: `Still want your seat on ${ctx.whenLabel}?`,
      html: crewSeatUnpaidEmailHtml({ ...ctx, siteUrl: siteUrl() }),
    }));
    if (ok) sent++;
  }
  return sent;
}

/** Sends one email about a seat to its owner. Skipped in the local test mode. */
async function emailAboutSeat(
  seatId: string,
  build: (ctx: { firstName: string; seat: ReturnType<typeof toSeatView>; whenLabel: string }) => { subject: string; html: string }
): Promise<boolean> {
  if (isE2ETestMode()) return false;
  try {
    const seat = await prisma.crewSeat.findUnique({
      where: { id: seatId },
      include: { slot: true, payments: true, user: { select: { email: true, crewProfile: { select: { firstName: true } } } } },
    });
    if (!seat?.user.email) return false;
    const view = toSeatView(seat, 0);
    const message = build({
      firstName: seat.user.crewProfile?.firstName ?? "there",
      seat: view,
      whenLabel: formatCrewTime(view.slot.startsAt),
    });
    const delivery = await sendTransactionalEmail({ to: seat.user.email, subject: message.subject, html: message.html });
    return delivery.sent;
  } catch (err) {
    console.error(`[crews] Email about seat ${seatId} failed:`, err);
    return false;
  }
}
