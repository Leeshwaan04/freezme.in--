import crypto from "crypto";
import { BookingStatus, LedgerEntryType, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";
import { getPassportBalance } from "@/lib/auth";
import { archiveDodoProduct, getDodoCheckoutSession, getDodoPayment, isDodoLiveConfigured } from "@/lib/payments/dodo";
import { getAdminEmails } from "@/lib/auth";
import { isE2ETestMode, isPaymentConfigured } from "@/lib/security/mode";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { releaseExpiredHolds } from "@/lib/bookings/holds";
import { evaluateCoupon } from "@/lib/bookings/coupons";
import { isVerifiedPartner } from "@/lib/partners/verified";

const HOLD_MINUTES = 10;

export type PaymentGateway = "DODO_LIVE" | "E2E_TEST";

export function isPassportProActive(user: {
  passportProActive?: boolean;
  passportProExpiresAt?: Date | null;
} | null): boolean {
  if (!user?.passportProActive) return false;
  if (!user.passportProExpiresAt) return true;
  return user.passportProExpiresAt > new Date();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface InitiateBookingInput {
  idempotencyKey: string;
  userId: string;
  slotId: string;
  quantity: number;
  couponCode?: string;
  redeemPassportPoints?: number;
  guestNotes?: string;
}

export async function initiateBookingHold(input: InitiateBookingInput) {
  const existing = await prisma.booking.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { experience: true, slot: true, partner: true, payments: true },
  });
  if (existing) {
    return { booking: existing, idempotentReplay: true };
  }

  if (!isPaymentConfigured()) {
    throw new Error("Online booking is temporarily unavailable. Please try again soon.");
  }
  if (input.quantity < 1 || input.quantity > 20) {
    throw new Error("Quantity must be between 1 and 20.");
  }

  // Seats locked by abandoned checkouts must be back in stock before we check availability.
  await releaseExpiredHolds().catch(() => 0);

  const [slot, user] = await Promise.all([
    prisma.liveInventorySlot.findUnique({
      where: { id: input.slotId },
      include: { experience: true, partner: true },
    }),
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, passportProActive: true, passportProExpiresAt: true },
    }),
  ]);

  if (!slot) throw new Error("Selected slot was not found.");
  if (!user) throw new Error("User account not found.");
  if (!(await isVerifiedPartner(slot.partnerId))) {
    throw new Error("This experience isn't open for online booking yet.");
  }
  if (slot.expiresAt < new Date() || slot.startsAt < new Date()) {
    throw new Error("This slot is no longer available. Refresh availability.");
  }
  if (slot.availableUnits < input.quantity) {
    throw new Error(`Only ${slot.availableUnits} seat(s) remaining on this slot.`);
  }

  const proMember = isPassportProActive(user);
  const subtotalInr = slot.basePriceInr * input.quantity;
  const convenienceFeeInr = proMember ? 0 : slot.convenienceFeeInr * input.quantity;
  const partnerDiscountInr = slot.discountInr * input.quantity;

  let couponDiscountInr = 0;
  let appliedCoupon: string | null = null;
  if (input.couponCode?.trim()) {
    const evaluation = await evaluateCoupon({
      code: input.couponCode,
      subtotalInr,
      userId: input.userId,
    });
    if (!evaluation.ok) throw new Error(evaluation.error ?? "Coupon could not be applied.");
    couponDiscountInr = evaluation.discountInr;
    appliedCoupon = evaluation.code;
  }

  const userBalance = await getPassportBalance(input.userId);
  const requestedPoints = Math.max(0, Math.min(input.redeemPassportPoints ?? 0, userBalance));
  const maxRedeemableInr = Math.floor(subtotalInr * 0.3);
  const passportPointsRedeemed = Math.min(requestedPoints, maxRedeemableInr);
  const passportDiscountInr = passportPointsRedeemed;

  const grossBeforeRewards = Math.max(0, subtotalInr + convenienceFeeInr - partnerDiscountInr - couponDiscountInr);
  const totalPaidInr = Math.max(0, grossBeforeRewards - passportDiscountInr);

  const commissionInr = Math.round((subtotalInr * slot.partner.commissionBps) / 10000);
  const netPartnerPayoutInr = Math.max(0, subtotalInr - partnerDiscountInr - commissionInr);

  const freezmeBookingCode = `FRZ-BK-${crypto.randomInt(100000, 999999)}`;
  const holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);
  const gateway = totalPaidInr === 0 ? "PASSPORT_ONLY" : isDodoLiveConfigured() ? "DODO_LIVE" : "E2E_TEST";

  const booking = await prisma.$transaction(async (tx) => {
    const updatedSlot = await tx.liveInventorySlot.updateMany({
      where: { id: slot.id, availableUnits: { gte: input.quantity } },
      data: { availableUnits: { decrement: input.quantity } },
    });
    if (updatedSlot.count === 0) {
      throw new Error("Those seats were just taken. Please pick another slot.");
    }

    const created = await tx.booking.create({
      data: {
        freezmeBookingCode,
        idempotencyKey: input.idempotencyKey,
        userId: input.userId,
        experienceId: slot.experienceId,
        slotId: slot.id,
        partnerId: slot.partnerId,
        status: BookingStatus.HOLD_RESERVED,
        quantity: input.quantity,
        unitPriceInr: slot.basePriceInr,
        convenienceFeeInr,
        discountInr: partnerDiscountInr + couponDiscountInr,
        passportPointsRedeemed,
        passportDiscountInr,
        totalPaidInr,
        commissionInr,
        netPartnerPayoutInr,
        holdExpiresAt,
        guestNotes: input.guestNotes,
        couponCode: appliedCoupon,
      },
      include: { experience: true, slot: true, partner: true, payments: true },
    });

    // Escrow redeemed points now so the same balance can't fund several holds at once.
    if (passportPointsRedeemed > 0) {
      await tx.passportLedger.create({
        data: {
          userId: input.userId,
          bookingId: created.id,
          pointsDelta: -passportPointsRedeemed,
          type: LedgerEntryType.REDEEM,
          category: slot.experience.category,
          description: `Redeemed on ${slot.experience.title} (${freezmeBookingCode})`,
        },
      });
    }

    await tx.paymentTransaction.create({
      data: {
        bookingId: created.id,
        gateway,
        gatewayOrderId: `order_${crypto.randomBytes(6).toString("hex")}`,
        amountInr: totalPaidInr,
        status: PaymentStatus.PENDING,
      },
    });

    return created;
  });

  await freezmeCache.del(`live-offers:${slot.experienceId}`);
  return { booking, idempotentReplay: false, passportProApplied: proMember };
}

async function alertOps(subject: string, html: string) {
  const to = getAdminEmails();
  await Promise.all(to.map((email) => sendTransactionalEmail({ to: email, subject, html }))).catch(
    () => undefined
  );
}

async function notifyVenue(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { experience: true, slot: true, user: true, partner: { include: { users: true } } },
  });
  if (!booking) return;
  const recipients = booking.partner.users.filter((u) => u.role === "PARTNER").map((u) => u.email);
  const body = `<p>New confirmed Freezme booking <strong>${escapeHtml(booking.freezmeBookingCode)}</strong>.</p>
    <ul>
      <li>Experience: ${escapeHtml(booking.experience.title)}</li>
      <li>Slot: ${escapeHtml(booking.slot?.slotLabel ?? "—")}</li>
      <li>Guests: ${booking.quantity}</li>
      <li>Guest name: ${escapeHtml(booking.user.name)}</li>
      <li>Paid by guest: ₹${booking.totalPaidInr.toLocaleString("en-IN")}</li>
      ${booking.guestNotes ? `<li>Notes: ${escapeHtml(booking.guestNotes)}</li>` : ""}
    </ul>
    <p>Please honour this booking at check-in using the code above.</p>`;
  await Promise.all(
    recipients.map((to) =>
      sendTransactionalEmail({
        to,
        subject: `New Freezme booking ${booking.freezmeBookingCode} — ${booking.experience.title}`,
        html: body,
      })
    )
  ).catch(() => undefined);
}

export async function confirmBookingPayment(params: {
  bookingId: string;
  userId: string;
  gateway?: PaymentGateway;
  dodoSessionId?: string;
  dodoPaymentId?: string;
}) {
  const booking = await prisma.booking.findFirst({
    where: { id: params.bookingId, userId: params.userId },
    include: {
      experience: true,
      partner: true,
      user: true,
      payments: { orderBy: { createdAt: "desc" } },
      slot: true,
    },
  });

  if (!booking) throw new Error("Booking not found.");
  if (booking.status === BookingStatus.CONFIRMED) {
    return { booking, alreadyConfirmed: true as const, earnedPoints: 0 };
  }

  const wasReleased =
    booking.status === BookingStatus.EXPIRED || booking.status === BookingStatus.CANCELLED;
  const holdLapsed = wasReleased || booking.holdExpiresAt < new Date();
  const needsPayment = booking.totalPaidInr > 0;

  // ---- 1. Verify real money before anything else changes ----
  let verifiedPaymentId: string | undefined;
  let verifiedOrderId: string | undefined;
  // What the customer was actually charged, for the record and for overcharge alerts (paise)
  let charge: { chargedPaise: number; taxPaise: number | null; overchargedPaise: number } | undefined;
  let resolvedGateway: PaymentGateway | "PASSPORT_ONLY" = "PASSPORT_ONLY";
  // Set when one payment covered several bookings (a whole plan)
  let bundleIds: string[] | null = null;

  if (needsPayment) {
    const requested: PaymentGateway = params.gateway ?? (isDodoLiveConfigured() ? "DODO_LIVE" : "E2E_TEST");

    if (requested === "E2E_TEST") {
      if (!isE2ETestMode()) throw new Error("Payment could not be verified.");
      resolvedGateway = "E2E_TEST";
      verifiedPaymentId = `e2e_pay_${crypto.randomBytes(6).toString("hex")}`;
    } else {
      if (!isDodoLiveConfigured()) throw new Error("Payments are not configured.");
      resolvedGateway = "DODO_LIVE";

      let paymentId = params.dodoPaymentId;
      if (!paymentId && params.dodoSessionId) {
        const session = await getDodoCheckoutSession(params.dodoSessionId);
        paymentId = session.payment_id ?? undefined;
      }
      if (!paymentId) throw new Error("Payment is still pending.");

      const dodoPayment = await getDodoPayment(paymentId);
      if (dodoPayment.status !== "succeeded") {
        throw new Error(`Payment is not complete (status: ${dodoPayment.status}).`);
      }
      // A plan checkout pays for several bookings at once: check the payment against all of them
      if (dodoPayment.metadata?.type === "BOOKING_BUNDLE") {
        bundleIds = (dodoPayment.metadata.bookingIds ?? "").split(",").filter(Boolean);
        if (!bundleIds.includes(booking.id)) throw new Error("This payment belongs to a different booking.");
      } else if (dodoPayment.metadata?.bookingId && dodoPayment.metadata.bookingId !== booking.id) {
        throw new Error("This payment belongs to a different booking.");
      }
      let expectedPaise = booking.totalPaidInr * 100;
      if (bundleIds) {
        const bundle = await prisma.booking.findMany({
          where: { id: { in: bundleIds }, userId: booking.userId },
          select: { totalPaidInr: true },
        });
        if (bundle.length !== bundleIds.length) {
          throw new Error("Payment does not match these bookings.");
        }
        expectedPaise = bundle.reduce((sum, b) => sum + b.totalPaidInr * 100, 0);
      }
      if (dodoPayment.currency !== "INR" || dodoPayment.total_amount < expectedPaise) {
        throw new Error("Payment amount or currency does not match this booking.");
      }
      // More than the shown price means tax was added on top (a product not set tax-inclusive).
      // The customer has paid, so the booking still goes through; the difference is flagged below.
      charge = {
        chargedPaise: dodoPayment.total_amount,
        taxPaise: dodoPayment.tax ?? null,
        overchargedPaise: dodoPayment.total_amount - expectedPaise,
      };
      const reused = await prisma.paymentTransaction.findFirst({
        where: {
          gatewayPaymentId: dodoPayment.payment_id,
          status: PaymentStatus.CAPTURED,
          bookingId: { notIn: bundleIds ?? [booking.id] },
        },
      });
      if (reused) throw new Error("This payment has already been applied to another booking.");

      verifiedPaymentId = dodoPayment.payment_id;
      verifiedOrderId = params.dodoSessionId ?? booking.payments[0]?.gatewayOrderId;
    }
  } else if (holdLapsed) {
    // Nothing is being paid and the hold is gone: make sure the seats are released.
    await releaseExpiredHolds().catch(() => 0);
    throw new Error("Your 10-minute hold expired. Please pick the slot again.");
  }

  // ---- 2. Single-winner confirmation (webhook and return-page can race) ----
  const proMember = isPassportProActive(booking.user);
  const earnRate = proMember ? 0.1 : 0.05;
  const earnedPoints = Math.max(proMember ? 50 : 25, Math.round(booking.totalPaidInr * earnRate));
  const partnerBookingRef = `DIR-${booking.freezmeBookingCode.slice(-4)}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  let outcome: "confirmed" | "already";
  try {
    outcome = await prisma.$transaction(async (tx) => {
      // Fast path: the hold is still ours, the seats are already counted against the slot.
      let claimed = await tx.booking.updateMany({
        where: { id: booking.id, status: BookingStatus.HOLD_RESERVED },
        data: {
          status: BookingStatus.CONFIRMED,
          partnerBookingRef,
          confirmedAt: new Date(),
          cancelledAt: null,
          cancellationReason: null,
        },
      });
      let relocked = false;

      if (claimed.count === 0) {
        // Not a live hold any more. A paid customer gets their seats back if they are still free.
        const lock = booking.slotId
          ? await tx.liveInventorySlot.updateMany({
              where: { id: booking.slotId, availableUnits: { gte: booking.quantity } },
              data: { availableUnits: { decrement: booking.quantity } },
            })
          : { count: 0 };
        const current = await tx.booking.findUnique({
          where: { id: booking.id },
          select: { status: true },
        });
        if (current?.status === BookingStatus.CONFIRMED) throw new Error("ALREADY_CONFIRMED");
        if (!needsPayment) throw new Error("HOLD_EXPIRED");
        if (lock.count === 0) throw new Error("LATE_PAYMENT_SOLD_OUT");

        claimed = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: { in: [BookingStatus.EXPIRED, BookingStatus.CANCELLED] },
          },
          data: {
            status: BookingStatus.CONFIRMED,
            partnerBookingRef,
            confirmedAt: new Date(),
            cancelledAt: null,
            cancellationReason: null,
          },
        });
        // Rolls back the seat re-lock above if someone else changed the booking meanwhile.
        if (claimed.count === 0) throw new Error("ALREADY_CONFIRMED");
        relocked = true;
      }

      const latestPayment = booking.payments[0];
      if (latestPayment) {
        await tx.paymentTransaction.update({
          where: { id: latestPayment.id },
          data: {
            gateway: resolvedGateway,
            gatewayOrderId: verifiedOrderId ?? latestPayment.gatewayOrderId,
            gatewayPaymentId: verifiedPaymentId ?? `pay_${crypto.randomBytes(6).toString("hex")}`,
            status: PaymentStatus.CAPTURED,
            rawPayload: {
              ...((latestPayment.rawPayload ?? {}) as Record<string, unknown>),
              mode: resolvedGateway,
              verifiedAt: new Date().toISOString(),
              late: holdLapsed,
              ...(charge ?? {}),
              ...(bundleIds ? { bundleBookingIds: bundleIds } : {}),
            },
          },
        });
      }

      if (relocked && booking.passportPointsRedeemed > 0) {
        // Points were returned when the hold lapsed; spend them again now that it is paid.
        await tx.passportLedger.create({
          data: {
            userId: booking.userId,
            bookingId: booking.id,
            pointsDelta: -booking.passportPointsRedeemed,
            type: LedgerEntryType.REDEEM,
            category: booking.experience.category,
            description: `Redeemed on ${booking.experience.title} (${booking.freezmeBookingCode})`,
          },
        });
      }

      await tx.passportLedger.create({
        data: {
          userId: booking.userId,
          bookingId: booking.id,
          pointsDelta: earnedPoints,
          type: LedgerEntryType.EARN,
          category: booking.experience.category,
          description: `${proMember ? "10% Passport Pro 2x" : "5% Passport"} reward for ${booking.experience.title}`,
        },
      });

      return "confirmed" as const;
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "ALREADY_CONFIRMED") {
      outcome = "already";
    } else if (message === "HOLD_EXPIRED") {
      throw new Error("Your 10-minute hold expired. Please pick the slot again.");
    } else if (message === "LATE_PAYMENT_SOLD_OUT") {
      // Money was taken but the seats are gone. There is no automatic refund path: flag it loudly for a human.
      void recordAnalyticsEvent({
        eventName: "PAYMENT_NEEDS_MANUAL_RESOLUTION",
        path: "/api/bookings/confirm",
        userId: booking.userId,
        meta: { bookingCode: booking.freezmeBookingCode, paymentId: verifiedPaymentId ?? "n/a" },
      });
      void alertOps(
        `ACTION NEEDED: paid booking ${booking.freezmeBookingCode} could not be fulfilled`,
        `<p>A customer paid after their 10-minute hold lapsed and the seats were no longer available.</p>
         <p>Booking: <strong>${escapeHtml(booking.freezmeBookingCode)}</strong><br/>Customer: ${escapeHtml(booking.user.email)}<br/>Payment: ${escapeHtml(verifiedPaymentId ?? "n/a")}<br/>Amount: ₹${booking.totalPaidInr.toLocaleString("en-IN")}</p>
         <p>Contact the customer and offer another slot.</p>`
      );
      throw new Error(
        "Your payment arrived after the hold expired and those seats were taken. Our team has been alerted and will contact you shortly."
      );
    } else {
      throw err;
    }
  }

  const confirmed = await prisma.booking.findUniqueOrThrow({
    where: { id: booking.id },
    include: { experience: true, slot: true, partner: true, payments: true, refunds: true },
  });

  if (outcome === "already") {
    if (confirmed.status !== BookingStatus.CONFIRMED) {
      throw new Error("This booking could not be confirmed. Please try again.");
    }
    return { booking: confirmed, alreadyConfirmed: true as const, earnedPoints: 0 };
  }

  await freezmeCache.del(`live-offers:${booking.experienceId}`);

  // The one-off Dodo product for this booking has done its job: stop it being bought again
  const dodoProductId = ((booking.payments[0]?.rawPayload ?? {}) as { dodoProductId?: unknown }).dodoProductId;
  if (resolvedGateway === "DODO_LIVE" && typeof dodoProductId === "string") {
    void archiveDodoProduct(dodoProductId).catch((err) =>
      console.error(`[payments] Could not archive Dodo product ${dodoProductId}:`, err)
    );
  }

  // One alert per payment: for a plan, the first booking in it speaks for the rest
  if (charge && charge.overchargedPaise > 0 && (!bundleIds || bundleIds[0] === booking.id)) {
    const extra = (charge.overchargedPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const shown = ((charge.chargedPaise - charge.overchargedPaise) / 100).toLocaleString("en-IN");
    const what = bundleIds
      ? `Plan payment for ${bundleIds.length} bookings (first: ${confirmed.freezmeBookingCode})`
      : `Booking ${confirmed.freezmeBookingCode}`;
    console.error(`[payments] ${what} was charged ₹${extra} more than the shown ₹${shown}. Check the Dodo products are tax-inclusive.`);
    void alertOps(
      `CHECK: ${confirmed.freezmeBookingCode} charged ₹${extra} above the shown price`,
      `<p>${escapeHtml(what)} showed ₹${shown} but Dodo charged ₹${(charge.chargedPaise / 100).toLocaleString("en-IN")}${charge.taxPaise ? ` (tax ₹${(charge.taxPaise / 100).toLocaleString("en-IN")})` : ""}.</p>
       <p>This usually means a Dodo product's price is not set to tax-inclusive. Run <code>scripts/check-dodo-products.ts</code>.</p>`
    );
  }

  void recordAnalyticsEvent({
    eventName: "PAYMENT_CONFIRMED",
    path: "/bookings",
    userId: booking.userId,
    meta: {
      bookingCode: confirmed.freezmeBookingCode,
      totalPaidInr: confirmed.totalPaidInr,
      gateway: resolvedGateway,
    },
  });

  if (booking.user?.email) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
    void sendTransactionalEmail({
      to: booking.user.email,
      subject: `Confirmed: ${booking.experience.title} (${confirmed.freezmeBookingCode})`,
      html: `<p>Hi ${escapeHtml(booking.user.name)},</p><p>Your Freezme booking <strong>${escapeHtml(confirmed.freezmeBookingCode)}</strong> for <strong>${escapeHtml(booking.experience.title)}</strong> (${confirmed.quantity} guest${confirmed.quantity > 1 ? "s" : ""}) is confirmed${booking.slot ? ` — ${escapeHtml(booking.slot.slotLabel)}` : ""}.</p><p>Show this code at check-in. Total paid: ₹${confirmed.totalPaidInr.toLocaleString("en-IN")} · +${earnedPoints} Passport points earned. All bookings are final.</p><p>View your pass: <a href="${siteUrl}/bookings">${siteUrl}/bookings</a></p>`,
    });
  }
  void notifyVenue(booking.id);

  return { booking: confirmed, earnedPoints, alreadyConfirmed: false as const };
}
