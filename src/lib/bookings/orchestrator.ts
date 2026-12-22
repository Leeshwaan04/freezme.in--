import crypto from "crypto";
import { BookingStatus, LedgerEntryType, PaymentStatus, RefundStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";
import { getPassportBalance } from "@/lib/auth";
import { getPartnerAdapter } from "@/lib/partners/registry";
import {
  isRazorpayLiveConfigured,
  verifyRazorpayPaymentSignature,
} from "@/lib/payments/razorpay";
import { isSandboxPaymentAllowed } from "@/lib/security/mode";

const HOLD_MINUTES = 10;

export function isPassportProActive(user: {
  passportProActive?: boolean;
  passportProExpiresAt?: Date | null;
} | null): boolean {
  if (!user?.passportProActive) return false;
  if (!user.passportProExpiresAt) return true;
  return user.passportProExpiresAt > new Date();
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
    include: {
      experience: true,
      slot: true,
      partner: true,
      payments: true,
    },
  });
  if (existing) {
    return { booking: existing, idempotentReplay: true };
  }

  if (input.quantity < 1 || input.quantity > 20) {
    throw new Error("Quantity must be between 1 and 20.");
  }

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

  if (!slot) throw new Error("Selected inventory slot was not found.");
  if (!user) throw new Error("User account not found.");
  if (slot.expiresAt < new Date()) throw new Error("This live slot quote has expired. Refresh availability.");
  if (slot.availableUnits < input.quantity) {
    throw new Error(`Only ${slot.availableUnits} units remaining on this supplier slot.`);
  }

  const proMember = isPassportProActive(user);
  let couponDiscountInr = 0;
  const subtotalInr = slot.basePriceInr * input.quantity;
  // Passport Pro waives Freezme convenience fees
  const convenienceFeeInr = proMember ? 0 : slot.convenienceFeeInr * input.quantity;
  const partnerDiscountInr = slot.discountInr * input.quantity;

  if (input.couponCode) {
    const coupon = await prisma.coupon.findUnique({
      where: { code: input.couponCode.trim().toUpperCase() },
    });
    if (coupon && coupon.isActive && coupon.expiresAt > new Date() && subtotalInr >= coupon.minSpendInr) {
      if (coupon.discountType === "PERCENT") {
        couponDiscountInr = Math.min(coupon.maxDiscountInr, Math.round((subtotalInr * coupon.discountValue) / 100));
      } else {
        couponDiscountInr = Math.min(coupon.maxDiscountInr, coupon.discountValue);
      }
    }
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

  const booking = await prisma.$transaction(async (tx) => {
    const updatedSlot = await tx.liveInventorySlot.updateMany({
      where: { id: slot.id, availableUnits: { gte: input.quantity } },
      data: { availableUnits: { decrement: input.quantity } },
    });
    if (updatedSlot.count === 0) {
      throw new Error("Insufficient inventory available while locking hold.");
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
      },
      include: {
        experience: true,
        slot: true,
        partner: true,
        payments: true,
      },
    });

    await tx.paymentTransaction.create({
      data: {
        bookingId: created.id,
        gateway:
          totalPaidInr === 0
            ? "PASSPORT_ONLY"
            : isRazorpayLiveConfigured()
              ? "RAZORPAY_LIVE"
              : "RAZORPAY_SIM",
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

export async function confirmBookingPayment(params: {
  bookingId: string;
  userId: string;
  gateway?: "RAZORPAY_LIVE" | "RAZORPAY_SIM" | "CASHFREE_SIM";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
}) {
  const booking = await prisma.booking.findFirst({
    where: { id: params.bookingId, userId: params.userId },
    include: {
      experience: true,
      partner: true,
      user: true,
      payments: true,
      slot: true,
    },
  });

  if (!booking) throw new Error("Booking not found.");
  if (booking.status === BookingStatus.CONFIRMED) {
    return { booking, alreadyConfirmed: true };
  }

  if (booking.status !== BookingStatus.HOLD_RESERVED) {
    throw new Error(`Cannot confirm booking in status ${booking.status}.`);
  }

  if (booking.holdExpiresAt < new Date()) {
    await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.EXPIRED },
      });
      if (booking.slotId) {
        await tx.liveInventorySlot.update({
          where: { id: booking.slotId },
          data: { availableUnits: { increment: booking.quantity } },
        });
      }
    });
    throw new Error("Booking hold expired (10 minute limit exceeded). Inventory released.");
  }

  const sandboxAllowed = isSandboxPaymentAllowed();

  // Require live Razorpay HMAC verification whenever live keys are active or in strict production
  if (booking.totalPaidInr > 0) {
    const requestedGateway = params.gateway ?? (sandboxAllowed ? "RAZORPAY_SIM" : "RAZORPAY_LIVE");
    if (!sandboxAllowed && requestedGateway !== "RAZORPAY_LIVE") {
      throw new Error("Sandbox payment gateways are disabled in live production mode.");
    }

    if (requestedGateway === "RAZORPAY_LIVE") {
      if (!params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature) {
        throw new Error("Missing Razorpay payment signature details.");
      }
      const expectedOrderId = booking.payments[0]?.gatewayOrderId;
      if (expectedOrderId && params.razorpayOrderId !== expectedOrderId) {
        throw new Error("Razorpay order ID mismatch.");
      }
      const valid = verifyRazorpayPaymentSignature({
        orderId: params.razorpayOrderId,
        paymentId: params.razorpayPaymentId,
        signature: params.razorpaySignature,
      });
      if (!valid) {
        throw new Error("Invalid Razorpay payment signature.");
      }
    }
  }

  const adapter = getPartnerAdapter(booking.partner.code);
  let partnerBookingRef = `LOC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  if (adapter?.createBooking && booking.slotId) {
    const partnerRes = await adapter.createBooking({
      idempotencyKey: booking.idempotencyKey,
      freezmeBookingCode: booking.freezmeBookingCode,
      experienceId: booking.experienceId,
      slotId: booking.slotId,
      quantity: booking.quantity,
      customerName: booking.user.name,
      customerEmail: booking.user.email,
      guestNotes: booking.guestNotes ?? undefined,
    });
    partnerBookingRef = partnerRes.partnerBookingRef;
  }

  const proMember = isPassportProActive(booking.user);
  const earnRate = proMember ? 0.1 : 0.05;
  const earnedPoints = Math.max(proMember ? 50 : 25, Math.round(booking.totalPaidInr * earnRate));

  const confirmed = await prisma.$transaction(async (tx) => {
    const latestPayment = booking.payments[0];
    if (latestPayment) {
      await tx.paymentTransaction.update({
        where: { id: latestPayment.id },
        data: {
          gateway: params.gateway ?? latestPayment.gateway,
          gatewayOrderId: params.razorpayOrderId ?? latestPayment.gatewayOrderId,
          gatewayPaymentId:
            params.razorpayPaymentId ?? `pay_${crypto.randomBytes(6).toString("hex")}`,
          status: PaymentStatus.CAPTURED,
          rawPayload: {
            mode: params.gateway === "RAZORPAY_LIVE" ? "razorpay_live" : "sandbox_capture",
            verifiedAt: new Date().toISOString(),
          },
        },
      });
    }

    if (booking.passportPointsRedeemed > 0) {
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

    return tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONFIRMED,
        partnerBookingRef,
        confirmedAt: new Date(),
      },
      include: {
        experience: true,
        slot: true,
        partner: true,
        payments: true,
        refunds: true,
      },
    });
  });

  return { booking: confirmed, earnedPoints, alreadyConfirmed: false };
}

export async function cancelAndRefundBooking(params: {
  bookingId: string;
  userId: string;
  reason: string;
}) {
  const booking = await prisma.booking.findFirst({
    where: { id: params.bookingId, userId: params.userId },
    include: { experience: true, partner: true, slot: true, payments: true },
  });

  if (!booking) throw new Error("Booking not found.");
  if (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.REFUNDED) {
    throw new Error("Booking is already cancelled.");
  }

  const adapter = getPartnerAdapter(booking.partner.code);
  if (adapter?.cancelBooking && booking.partnerBookingRef) {
    await adapter.cancelBooking({
      partnerBookingRef: booking.partnerBookingRef,
      reason: params.reason,
    });
  }

  const refundAmount = booking.status === BookingStatus.CONFIRMED ? booking.totalPaidInr : 0;

  const updated = await prisma.$transaction(async (tx) => {
    if (booking.slotId) {
      await tx.liveInventorySlot.update({
        where: { id: booking.slotId },
        data: { availableUnits: { increment: booking.quantity } },
      });
    }

    if (refundAmount > 0) {
      await tx.refundRecord.create({
        data: {
          bookingId: booking.id,
          amountInr: refundAmount,
          status: RefundStatus.PROCESSED,
          reason: params.reason,
          processedAt: new Date(),
        },
      });

      await tx.paymentTransaction.updateMany({
        where: { bookingId: booking.id, status: PaymentStatus.CAPTURED },
        data: { status: PaymentStatus.REFUNDED },
      });
    }

    if (booking.passportPointsRedeemed > 0 && booking.status === BookingStatus.CONFIRMED) {
      await tx.passportLedger.create({
        data: {
          userId: booking.userId,
          bookingId: booking.id,
          pointsDelta: booking.passportPointsRedeemed,
          type: LedgerEntryType.BONUS,
          category: booking.experience.category,
          description: `Passport points restored after cancelling ${booking.freezmeBookingCode}`,
        },
      });
    }

    return tx.booking.update({
      where: { id: booking.id },
      data: {
        status: refundAmount > 0 ? BookingStatus.REFUNDED : BookingStatus.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: params.reason,
      },
      include: {
        experience: true,
        slot: true,
        partner: true,
        payments: true,
        refunds: true,
      },
    });
  });

  await freezmeCache.del(`live-offers:${booking.experienceId}`);
  return updated;
}
