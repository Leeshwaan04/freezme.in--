import { releaseExpiredHolds } from "@/lib/bookings/holds";
import { verifiedPartnerWhere } from "@/lib/partners/verified";
import { externalListingsFor, type ExternalListing } from "@/lib/partners/external-listings";
import { listedExperienceWhere } from "@/lib/partners/listed";
import { ExperienceCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { freezmeCache } from "@/lib/cache";

export const MUMBAI_HUBS: Record<string, { lat: number; lng: number; label: string }> = {
  "Bandra West": { lat: 19.0596, lng: 72.8295, label: "Bandra West" },
  "Lower Parel": { lat: 18.9932, lng: 72.8300, label: "Lower Parel" },
  "Colaba": { lat: 18.9067, lng: 72.8147, label: "Colaba" },
  "Kala Ghoda": { lat: 18.9281, lng: 72.8323, label: "Kala Ghoda" },
  "Juhu": { lat: 19.1075, lng: 72.8263, label: "Juhu" },
  "Andheri West": { lat: 19.1364, lng: 72.8296, label: "Andheri West" },
  "Powai": { lat: 19.1176, lng: 72.9060, label: "Powai" },
  "Worli": { lat: 19.0176, lng: 72.8162, label: "Worli" },
  "Mumbai Central": { lat: 19.0178, lng: 72.8478, label: "All Mumbai" },
};

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DiscoverParams {
  q?: string;
  category?: string;
  mood?: string;
  neighborhood?: string;
  maxBudgetInr?: number;
  partySize?: number;
  radiusKm?: number;
  anchorLat?: number;
  anchorLng?: number;
  userId?: string;
  source?: "SEARCH_BAR" | "AI_CONCIERGE";
  logSearch?: boolean;
}

export interface DiscoveredExperience {
  id: string;
  freezmeId: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: ExperienceCategory;
  subcategory: string;
  moodTags: string[];
  vibeKeywords: string[];
  city: string;
  neighborhood: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  imageUrl: string;
  durationMinutes: number;
  indicativePriceInr: number;
  priceTier: string;
  minGroupSize: number;
  maxGroupSize: number;
  bookingMethod: string;
  cancellationPolicy: string;
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  supplierCount: number;
  supplierNames: string[];
  lowestLivePriceInr: number | null;
  hasLiveInventory: boolean;
  nextSlotLabel: string | null;
  personalizationScore: number;
  personalizationReason: string | null;
  catalogUpdatedAt: string;
  /** Real listings on booking sites (BookMyShow, District, …) */
  externalListings: ExternalListing[];
}

export async function discoverExperiences(params: DiscoverParams): Promise<{
  items: DiscoveredExperience[];
  total: number;
  fromCache: boolean;
  anchorLabel: string;
}> {
  const anchorHub =
    params.neighborhood && MUMBAI_HUBS[params.neighborhood]
      ? MUMBAI_HUBS[params.neighborhood]
      : MUMBAI_HUBS["Bandra West"];
  const anchorLat = params.anchorLat ?? anchorHub.lat;
  const anchorLng = params.anchorLng ?? anchorHub.lng;
  const radiusKm = params.radiusKm ?? 25;
  const partySize = params.partySize ?? 2;

  const cacheKey = `discover:${JSON.stringify({
    q: params.q?.toLowerCase().trim() ?? "",
    category: params.category ?? "",
    mood: params.mood ?? "",
    neighborhood: params.neighborhood ?? "",
    maxBudgetInr: params.maxBudgetInr ?? 0,
    partySize,
    radiusKm,
    userId: params.userId ?? "",
  })}`;

  const cached = await freezmeCache.get<DiscoveredExperience[]>(cacheKey);
  if (cached) {
    return {
      items: cached,
      total: cached.length,
      fromCache: true,
      anchorLabel: anchorHub.label,
    };
  }

  const prefProfile = params.userId
    ? await prisma.customerPreferenceProfile.findUnique({ where: { userId: params.userId } })
    : null;

  const where: Prisma.ExperienceCatalogWhereInput = {
    city: "Mumbai",
    minGroupSize: { lte: partySize },
    maxGroupSize: { gte: partySize },
    // Only experiences someone can actually book: a real link-out or a verified venue's slots
    AND: [listedExperienceWhere()],
  };

  if (params.category && params.category !== "ALL") {
    where.category = params.category as ExperienceCategory;
  }
  if (params.mood && params.mood !== "ALL") {
    where.moodTags = { has: params.mood };
  }
  if (params.maxBudgetInr) {
    const perPersonCap = Math.ceil(params.maxBudgetInr / Math.max(1, partySize));
    where.indicativePriceInr = { lte: perPersonCap };
  }
  if (params.q && params.q.trim().length > 0) {
    const q = params.q.trim();
    const tokens = q
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2 && !["mumbai", "this", "weekend", "find", "things", "with", "under", "plan"].includes(t));

    if (tokens.length > 0) {
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { subtitle: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { subcategory: { contains: q, mode: "insensitive" } },
        { neighborhood: { contains: q, mode: "insensitive" } },
        ...tokens.flatMap((token): Prisma.ExperienceCatalogWhereInput[] => [
          { title: { contains: token, mode: "insensitive" } },
          { subcategory: { contains: token, mode: "insensitive" } },
          { description: { contains: token, mode: "insensitive" } },
          { moodTags: { has: token } },
          { vibeKeywords: { has: token } },
        ]),
      ];
    }
  }

  await releaseExpiredHolds().catch(() => 0);
  const now = new Date();
  const rows = await prisma.experienceCatalog.findMany({
    where,
    include: {
      primaryPartner: true,
      liveSlots: {
        where: {
          availableUnits: { gt: 0 },
          expiresAt: { gt: now },
          startsAt: { gt: now },
          partner: verifiedPartnerWhere,
        },
        include: { partner: true },
        orderBy: { finalPriceInr: "asc" },
      },
    },
    orderBy: [{ isFeatured: "desc" }, { rating: "desc" }],
  });

  const mapped: DiscoveredExperience[] = rows
    .map((exp) => {
      const distanceKm = Number(haversineKm(anchorLat, anchorLng, exp.latitude, exp.longitude).toFixed(1));
      const supplierNames = Array.from(new Set(exp.liveSlots.map((s) => s.supplierDisplayName)));
      const lowestLive = exp.liveSlots.length > 0 ? exp.liveSlots[0] : null;

      let personalizationScore = exp.rating * 10 + (exp.isFeatured ? 5 : 0);
      const reasons: string[] = [];

      if (prefProfile) {
        const moodOverlap = exp.moodTags.filter((m) => prefProfile.preferredMoods.includes(m));
        if (moodOverlap.length > 0) {
          personalizationScore += 14 * moodOverlap.length;
          reasons.push(`Matches your ${moodOverlap[0].replace("-", " ")} taste`);
        }
        if (prefProfile.preferredCategories.includes(exp.category)) {
          personalizationScore += 10;
          reasons.push(`Frequent ${exp.category.toLowerCase()} pick`);
        }
        if (prefProfile.preferredNeighborhoods.includes(exp.neighborhood)) {
          personalizationScore += 8;
          reasons.push(`In ${exp.neighborhood}`);
        }
        if (
          exp.indicativePriceInr >= prefProfile.minBudgetInr &&
          exp.indicativePriceInr <= prefProfile.maxBudgetInr
        ) {
          personalizationScore += 6;
        }
      }

      if (params.neighborhood && exp.neighborhood.toLowerCase() === params.neighborhood.toLowerCase()) {
        personalizationScore += 12;
      }

      return {
        id: exp.id,
        freezmeId: exp.freezmeId,
        slug: exp.slug,
        title: exp.title,
        subtitle: exp.subtitle,
        description: exp.description,
        category: exp.category,
        subcategory: exp.subcategory,
        moodTags: exp.moodTags,
        vibeKeywords: exp.vibeKeywords,
        city: exp.city,
        neighborhood: exp.neighborhood,
        address: exp.address,
        latitude: exp.latitude,
        longitude: exp.longitude,
        distanceKm,
        imageUrl: exp.imageUrl,
        durationMinutes: exp.durationMinutes,
        indicativePriceInr: exp.indicativePriceInr,
        priceTier: exp.priceTier,
        minGroupSize: exp.minGroupSize,
        maxGroupSize: exp.maxGroupSize,
        bookingMethod: exp.bookingMethod,
        cancellationPolicy: exp.cancellationPolicy,
        rating: exp.rating,
        reviewCount: exp.reviewCount,
        isFeatured: exp.isFeatured,
        supplierCount: new Set(exp.liveSlots.map((s) => s.partnerId)).size,
        supplierNames,
        lowestLivePriceInr: lowestLive ? lowestLive.finalPriceInr : null,
        hasLiveInventory: exp.liveSlots.length > 0,
        nextSlotLabel: lowestLive ? lowestLive.slotLabel : null,
        personalizationScore: Number(personalizationScore.toFixed(1)),
        personalizationReason: reasons[0] ?? null,
        catalogUpdatedAt: exp.catalogUpdatedAt.toISOString(),
        externalListings: externalListingsFor(exp.freezmeId),
      };
    })
    .filter((item) => item.distanceKm <= radiusKm)
    .sort((a, b) => b.personalizationScore - a.personalizationScore);

  await freezmeCache.set(cacheKey, mapped, 30);

  if (params.logSearch !== false && (params.q || params.mood || params.category)) {
    await prisma.searchLog
      .create({
        data: {
          queryText: params.q || `${params.mood ?? "ALL"}:${params.category ?? "ALL"}`,
          moodFilter: params.mood ?? null,
          maxBudgetInr: params.maxBudgetInr ?? null,
          radiusKm,
          resultCount: mapped.length,
          source: params.source ?? "SEARCH_BAR",
          userId: params.userId ?? null,
        },
      })
      .catch(() => undefined);
  }

  return {
    items: mapped,
    total: mapped.length,
    fromCache: false,
    anchorLabel: anchorHub.label,
  };
}
