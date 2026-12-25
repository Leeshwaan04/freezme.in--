import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";
import { releaseExpiredHolds } from "@/lib/bookings/holds";
import { verifiedPartnerWhere } from "@/lib/partners/verified";

export interface ComparedOffer {
  slotId: string;
  partnerId: string;
  partnerCode: string;
  supplierDisplayName: string;
  adapterType: string;
  slotLabel: string;
  startsAt: string;
  basePriceInr: number;
  convenienceFeeInr: number;
  offerLabel?: string;
  discountInr: number;
  finalPriceInr: number;
  availableUnits: number;
  seatSummary?: string;
  bookingChannel: string;
  affiliateUrl?: string;
  supportsUnifiedCheckout: boolean;
  lastSyncedAt: string;
  isLiveConfirmed: boolean;
}

/**
 * Bookable offers for an experience: only slots owned by verified partner venues
 * (see partners/verified.ts) that are in the future, unexpired and in stock.
 */
export async function getLiveComparedOffers(experienceId: string): Promise<{
  offers: ComparedOffer[];
  fromCache: boolean;
  checkedAt: string;
}> {
  const cacheKey = `live-offers:${experienceId}`;
  const cached = await freezmeCache.get<ComparedOffer[]>(cacheKey);
  if (cached) {
    return { offers: cached, fromCache: true, checkedAt: new Date().toISOString() };
  }

  // Seats held by abandoned checkouts must come back before we quote availability.
  await releaseExpiredHolds().catch(() => 0);

  const now = new Date();
  const slots = await prisma.liveInventorySlot.findMany({
    where: {
      experienceId,
      availableUnits: { gt: 0 },
      expiresAt: { gt: now },
      startsAt: { gt: now },
      partner: verifiedPartnerWhere,
    },
    include: { partner: true },
    orderBy: { finalPriceInr: "asc" },
  });

  const offers = slots.map(
    (s): ComparedOffer => ({
      slotId: s.id,
      partnerId: s.partnerId,
      partnerCode: s.partner.code,
      supplierDisplayName: s.supplierDisplayName,
      adapterType: s.partner.adapterType,
      slotLabel: s.slotLabel,
      startsAt: s.startsAt.toISOString(),
      basePriceInr: s.basePriceInr,
      convenienceFeeInr: s.convenienceFeeInr,
      offerLabel: visitorOfferLabel(s.offerLabel),
      discountInr: s.discountInr,
      finalPriceInr: s.finalPriceInr,
      availableUnits: s.availableUnits,
      seatSummary: s.seatSummary ?? undefined,
      bookingChannel: s.bookingChannel,
      affiliateUrl: undefined,
      supportsUnifiedCheckout: true,
      lastSyncedAt: s.lastSyncedAt.toISOString(),
      isLiveConfirmed: true,
    })
  );

  await freezmeCache.set(cacheKey, offers, 20);
  return { offers, fromCache: false, checkedAt: new Date().toISOString() };
}

/**
 * Venues write their own offer labels ("Rackets Included"). Older slots were stamped with internal
 * terms like "Direct Merchant Zero Fee"; show visitors what that means instead.
 */
export function visitorOfferLabel(label: string | null | undefined): string | undefined {
  const trimmed = label?.trim();
  if (!trimmed) return undefined;
  if (/direct merchant|zero (convenience )?fee/i.test(trimmed)) return "No booking fee";
  return trimmed;
}
