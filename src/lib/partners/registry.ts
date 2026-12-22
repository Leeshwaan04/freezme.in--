import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";
import {
  AffiliatePartnerAdapter,
  BookMyShowMockAdapter,
  DirectMerchantAdapter,
  DistrictMockAdapter,
} from "@/lib/partners/adapters";
import type { MarketplacePartner } from "@/lib/partners/types";

const adapters: MarketplacePartner[] = [
  new DirectMerchantAdapter(),
  new BookMyShowMockAdapter(),
  new DistrictMockAdapter(),
  new AffiliatePartnerAdapter(),
];

const adapterMap = new Map<string, MarketplacePartner>(adapters.map((a) => [a.code, a]));

export function getAllPartnerAdapters(): MarketplacePartner[] {
  return adapters;
}

export function getPartnerAdapter(code: string): MarketplacePartner | undefined {
  return adapterMap.get(code);
}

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

export async function getLiveComparedOffers(experienceId: string): Promise<{
  offers: ComparedOffer[];
  fromCache: boolean;
  checkedAt: string;
}> {
  const cacheKey = `live-offers:${experienceId}`;
  const cached = await freezmeCache.get<ComparedOffer[]>(cacheKey);
  if (cached) {
    return {
      offers: cached,
      fromCache: true,
      checkedAt: new Date().toISOString(),
    };
  }

  const dbPartners = await prisma.partnerIntegration.findMany();
  const partnerByCode = new Map(dbPartners.map((p) => [p.code, p]));

  const results = await Promise.all(
    adapters.map(async (adapter) => {
      const dbPartner = partnerByCode.get(adapter.code);
      if (dbPartner && dbPartner.status === "PAUSED") return [];

      const [avail, pricing] = await Promise.all([
        adapter.getAvailability(experienceId),
        adapter.getPricing(experienceId),
      ]);

      const quoteMap = new Map(pricing.quotes.map((q) => [q.slotId, q]));
      return avail.slots.map((slot): ComparedOffer => {
        const quote = quoteMap.get(slot.slotId);
        return {
          slotId: slot.slotId,
          partnerId: dbPartner?.id ?? "",
          partnerCode: adapter.code,
          supplierDisplayName: slot.supplierDisplayName,
          adapterType: adapter.adapterType,
          slotLabel: slot.slotLabel,
          startsAt: slot.startsAt,
          basePriceInr: quote?.basePriceInr ?? 0,
          convenienceFeeInr: quote?.convenienceFeeInr ?? 0,
          offerLabel: quote?.offerLabel,
          discountInr: quote?.discountInr ?? 0,
          finalPriceInr: quote?.finalPriceInr ?? 0,
          availableUnits: slot.availableUnits,
          seatSummary: slot.seatSummary,
          bookingChannel: slot.bookingChannel,
          affiliateUrl: slot.affiliateUrl,
          supportsUnifiedCheckout: Boolean(adapter.createBooking) && slot.bookingChannel !== "AFFILIATE_LINK",
          lastSyncedAt: slot.lastSyncedAt,
          isLiveConfirmed: !slot.isStale && (quote?.isLiveConfirmed ?? false),
        };
      });
    })
  );

  const flat = results
    .flat()
    .filter((o) => o.availableUnits > 0)
    .sort((a, b) => a.finalPriceInr - b.finalPriceInr);

  await freezmeCache.set(cacheKey, flat, 20);

  return {
    offers: flat,
    fromCache: false,
    checkedAt: new Date().toISOString(),
  };
}
