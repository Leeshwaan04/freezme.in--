import crypto from "crypto";
import { prisma } from "@/lib/db";
import type {
  AvailabilityResponse,
  ExperienceOfferSummary,
  MarketplacePartner,
  PartnerBookingConfirmation,
  PartnerBookingRequest,
  PartnerBookingStatus,
  PartnerCancellationRequest,
  PartnerCancellationResponse,
  PartnerCapability,
  PricingResponse,
  SearchQuery,
} from "@/lib/partners/types";

abstract class BasePrismaPartnerAdapter implements MarketplacePartner {
  abstract readonly code: string;
  abstract readonly name: string;
  abstract readonly adapterType: "DIRECT_MERCHANT" | "AUTHORIZED_API" | "AFFILIATE" | "MANUAL_FEED";
  abstract readonly capabilities: PartnerCapability[];
  protected abstract readonly simulatedLatencyMs: number;

  async searchExperiences(query: SearchQuery): Promise<ExperienceOfferSummary[]> {
    const partner = await prisma.partnerIntegration.findUnique({ where: { code: this.code } });
    if (!partner || partner.status === "PAUSED") return [];

    const slots = await prisma.liveInventorySlot.findMany({
      where: {
        partnerId: partner.id,
        availableUnits: { gt: 0 },
        expiresAt: { gt: new Date() },
        experience: {
          ...(query.city ? { city: { equals: query.city, mode: "insensitive" } } : {}),
          ...(query.neighborhood
            ? { neighborhood: { contains: query.neighborhood, mode: "insensitive" } }
            : {}),
          ...(query.category ? { category: query.category as never } : {}),
          ...(query.mood ? { moodTags: { has: query.mood } } : {}),
          ...(query.maxPriceInr ? { indicativePriceInr: { lte: query.maxPriceInr } } : {}),
        },
      },
      include: { experience: true },
      take: 25,
    });

    const seen = new Set<string>();
    const results: ExperienceOfferSummary[] = [];
    for (const slot of slots) {
      if (seen.has(slot.experience.id)) continue;
      seen.add(slot.experience.id);
      results.push({
        experienceId: slot.experience.id,
        freezmeId: slot.experience.freezmeId,
        title: slot.experience.title,
        category: slot.experience.category,
        partnerCode: this.code,
        supplierDisplayName: slot.supplierDisplayName,
        indicativePriceInr: slot.finalPriceInr,
        nextSlotLabel: slot.slotLabel,
      });
    }
    return results;
  }

  async getAvailability(experienceId: string): Promise<AvailabilityResponse> {
    const started = Date.now();
    const partner = await prisma.partnerIntegration.findUnique({ where: { code: this.code } });
    const now = new Date();

    const slots = partner
      ? await prisma.liveInventorySlot.findMany({
          where: { experienceId, partnerId: partner.id },
          orderBy: { startsAt: "asc" },
        })
      : [];

    return {
      experienceId,
      partnerCode: this.code,
      supplierDisplayName: this.name,
      slots: slots.map((s) => ({
        slotId: s.id,
        partnerCode: this.code,
        supplierDisplayName: s.supplierDisplayName,
        supplierProductRef: s.supplierProductRef,
        slotLabel: s.slotLabel,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        availableUnits: s.availableUnits,
        seatSummary: s.seatSummary ?? undefined,
        bookingChannel: s.bookingChannel as "UNIFIED_API" | "DIRECT_MERCHANT" | "AFFILIATE_LINK",
        affiliateUrl: s.affiliateUrl ?? undefined,
        lastSyncedAt: s.lastSyncedAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        isStale: s.expiresAt < now,
      })),
      fetchedAt: now.toISOString(),
      latencyMs: Math.max(this.simulatedLatencyMs, Date.now() - started),
    };
  }

  async getPricing(experienceId: string): Promise<PricingResponse> {
    const partner = await prisma.partnerIntegration.findUnique({ where: { code: this.code } });
    const now = new Date();
    const slots = partner
      ? await prisma.liveInventorySlot.findMany({
          where: { experienceId, partnerId: partner.id },
          orderBy: { finalPriceInr: "asc" },
        })
      : [];

    return {
      experienceId,
      partnerCode: this.code,
      supplierDisplayName: this.name,
      quotes: slots.map((s) => ({
        slotId: s.id,
        partnerCode: this.code,
        supplierDisplayName: s.supplierDisplayName,
        basePriceInr: s.basePriceInr,
        convenienceFeeInr: s.convenienceFeeInr,
        offerLabel: s.offerLabel ?? undefined,
        discountInr: s.discountInr,
        finalPriceInr: s.finalPriceInr,
        currency: "INR",
        quotedAt: now.toISOString(),
        isLiveConfirmed: s.expiresAt > now,
      })),
      fetchedAt: now.toISOString(),
    };
  }
}

export class DirectMerchantAdapter extends BasePrismaPartnerAdapter {
  readonly code = "direct-merchant";
  readonly name = "Freezme Direct Merchants";
  readonly adapterType = "DIRECT_MERCHANT" as const;
  readonly capabilities: PartnerCapability[] = [
    "search",
    "availability",
    "pricing",
    "createBooking",
    "getBookingStatus",
    "cancelBooking",
  ];
  protected readonly simulatedLatencyMs = 42;

  async createBooking(request: PartnerBookingRequest): Promise<PartnerBookingConfirmation> {
    const partnerBookingRef = `DIR-${request.freezmeBookingCode.slice(-4)}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      confirmedAt: new Date().toISOString(),
      message: "Confirmed directly with merchant via Freezme Business ledger.",
    };
  }

  async getBookingStatus(partnerBookingRef: string): Promise<PartnerBookingStatus> {
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      updatedAt: new Date().toISOString(),
    };
  }

  async cancelBooking(request: PartnerCancellationRequest): Promise<PartnerCancellationResponse> {
    return {
      partnerCode: this.code,
      partnerBookingRef: request.partnerBookingRef,
      cancelled: true,
      refundEligibleInr: 0,
      message: "Merchant notified and slot returned to Freezme Business live pool.",
    };
  }
}

export class BookMyShowMockAdapter extends BasePrismaPartnerAdapter {
  readonly code = "bms-mock";
  readonly name = "BookMyShow (Authorised Partner Sandbox)";
  readonly adapterType = "AUTHORIZED_API" as const;
  readonly capabilities: PartnerCapability[] = [
    "search",
    "availability",
    "pricing",
    "createBooking",
    "getBookingStatus",
    "cancelBooking",
  ];
  protected readonly simulatedLatencyMs = 115;

  async createBooking(request: PartnerBookingRequest): Promise<PartnerBookingConfirmation> {
    const partnerBookingRef = `BMS-${request.freezmeBookingCode.slice(-6)}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      confirmedAt: new Date().toISOString(),
      message: "Seat lock & e-ticket issued via Authorised Partner Sandbox API.",
    };
  }

  async getBookingStatus(partnerBookingRef: string): Promise<PartnerBookingStatus> {
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      updatedAt: new Date().toISOString(),
    };
  }

  async cancelBooking(request: PartnerCancellationRequest): Promise<PartnerCancellationResponse> {
    return {
      partnerCode: this.code,
      partnerBookingRef: request.partnerBookingRef,
      cancelled: true,
      refundEligibleInr: 0,
      message: "Ticket voided via partner cancellation hook.",
    };
  }
}

export class DistrictMockAdapter extends BasePrismaPartnerAdapter {
  readonly code = "district-mock";
  readonly name = "District by Zomato (Partner Feed Sandbox)";
  readonly adapterType = "AUTHORIZED_API" as const;
  readonly capabilities: PartnerCapability[] = [
    "search",
    "availability",
    "pricing",
    "createBooking",
    "getBookingStatus",
    "cancelBooking",
  ];
  protected readonly simulatedLatencyMs = 95;

  async createBooking(request: PartnerBookingRequest): Promise<PartnerBookingConfirmation> {
    const partnerBookingRef = `DST-${request.freezmeBookingCode.slice(-4)}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      confirmedAt: new Date().toISOString(),
      message: "Pass & table reservation synced via District partner integration.",
    };
  }

  async getBookingStatus(partnerBookingRef: string): Promise<PartnerBookingStatus> {
    return {
      partnerCode: this.code,
      partnerBookingRef,
      status: "CONFIRMED",
      updatedAt: new Date().toISOString(),
    };
  }

  async cancelBooking(request: PartnerCancellationRequest): Promise<PartnerCancellationResponse> {
    return {
      partnerCode: this.code,
      partnerBookingRef: request.partnerBookingRef,
      cancelled: true,
      refundEligibleInr: 0,
      message: "District pass cancelled and inventory freed.",
    };
  }
}

export class AffiliatePartnerAdapter extends BasePrismaPartnerAdapter {
  readonly code = "affiliate-feed";
  readonly name = "Stage-2 Affiliate & Curated Feed";
  readonly adapterType = "AFFILIATE" as const;
  readonly capabilities: PartnerCapability[] = ["search", "availability", "pricing"];
  protected readonly simulatedLatencyMs = 160;
  // Intentionally omits createBooking/cancelBooking to demonstrate graceful optional capabilities.
}
