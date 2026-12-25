import { BookingStatus, LedgerEntryType, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";
import { archiveDodoProduct, isDodoLiveConfigured } from "@/lib/payments/dodo";

type ReleaseReason = "EXPIRED" | "CANCELLED";

/**
 * Atomically releases one unpaid hold: returns the seats to the slot and any escrowed
 * Passport points to the user. Safe to call concurrently — only one caller can win.
 */
async function releaseOne(params: {
  bookingId: string;
  reason: ReleaseReason;
  userId?: string;
  expiredOnly?: boolean;
}): Promise<boolean> {
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.booking.updateMany({
      where: {
        id: params.bookingId,
        status: BookingStatus.HOLD_RESERVED,
        ...(params.userId ? { userId: params.userId } : {}),
        ...(params.expiredOnly ? { holdExpiresAt: { lt: now } } : {}),
      },
      data: {
        status: params.reason === "EXPIRED" ? BookingStatus.EXPIRED : BookingStatus.CANCELLED,
        cancelledAt: now,
        cancellationReason:
          params.reason === "EXPIRED" ? "Hold expired before payment" : "Hold released by customer",
      },
    });
    if (claimed.count === 0) return null;

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: params.bookingId },
      include: { experience: true },
    });

    if (booking.slotId) {
      await tx.liveInventorySlot.update({
        where: { id: booking.slotId },
        data: { availableUnits: { increment: booking.quantity } },
      });
    }

    if (booking.passportPointsRedeemed > 0) {
      await tx.passportLedger.create({
        data: {
          userId: booking.userId,
          bookingId: booking.id,
          pointsDelta: booking.passportPointsRedeemed,
          type: LedgerEntryType.BONUS,
          category: booking.experience.category,
          description: `Passport points returned — unpaid hold ${booking.freezmeBookingCode} released`,
        },
      });
    }

    await tx.paymentTransaction.updateMany({
      where: { bookingId: booking.id, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED },
    });

    return booking.experienceId;
  });

  if (result) {
    await freezmeCache.del(`live-offers:${result}`);
    return true;
  }
  return false;
}

/** Customer closes checkout / abandons: release their own unpaid hold immediately. */
export async function releaseHoldForUser(bookingId: string, userId: string): Promise<boolean> {
  return releaseOne({ bookingId, userId, reason: "CANCELLED" });
}

/** Return seats from every hold whose 10-minute window has passed. Called lazily and by the scheduler. */
export async function releaseExpiredHolds(limit = 200): Promise<number> {
  const expired = await prisma.booking.findMany({
    where: { status: BookingStatus.HOLD_RESERVED, holdExpiresAt: { lt: new Date() } },
    select: { id: true },
    take: limit,
  });
  let released = 0;
  for (const b of expired) {
    if (await releaseOne({ bookingId: b.id, reason: "EXPIRED", expiredOnly: true })) released += 1;
  }
  return released;
}

/**
 * Archives the one-off Dodo products of checkouts that were abandoned more than an hour ago,
 * so the Dodo catalog only keeps products someone could still be paying for. Not done at
 * release time on purpose: a customer may still be finishing payment on Dodo's page, and
 * late payments are honoured when seats remain.
 */
export async function archiveAbandonedDodoProducts(limit = 100): Promise<number> {
  if (!isDodoLiveConfigured()) return 0;
  const now = Date.now();
  const candidates = await prisma.paymentTransaction.findMany({
    where: {
      status: PaymentStatus.FAILED,
      gateway: "DODO_LIVE",
      booking: {
        status: { in: [BookingStatus.EXPIRED, BookingStatus.CANCELLED] },
        // released over an hour ago, within the last week (older ones were handled by earlier runs)
        cancelledAt: { lt: new Date(now - 60 * 60 * 1000), gt: new Date(now - 7 * 24 * 60 * 60 * 1000) },
      },
    },
    select: { id: true, rawPayload: true },
    orderBy: { createdAt: "asc" },
  });
  // JSON key checks are done here, not in SQL: a missing key is NULL there and NOT(NULL) drops the row
  const stale = candidates
    .filter((tx) => {
      const p = (tx.rawPayload ?? {}) as Record<string, unknown>;
      return typeof p.dodoProductId === "string" && p.dodoProductArchived !== true;
    })
    .slice(0, limit);
  let archived = 0;
  for (const tx of stale) {
    const payload = tx.rawPayload as Record<string, unknown>;
    if (typeof payload.dodoProductId !== "string") continue;
    try {
      await archiveDodoProduct(payload.dodoProductId);
      await prisma.paymentTransaction.update({
        where: { id: tx.id },
        data: { rawPayload: { ...payload, dodoProductArchived: true } },
      });
      archived += 1;
    } catch (err) {
      console.error(`[payments] Could not archive Dodo product ${payload.dodoProductId}:`, err);
    }
  }
  return archived;
}
