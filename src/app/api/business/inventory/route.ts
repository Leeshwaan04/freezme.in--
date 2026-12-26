import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ExperienceCategory, PriceTier } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { freezmeCache } from "@/lib/cache";
import { MUMBAI_HUBS } from "@/lib/search/discovery";
import { submitUrlsToIndexNow } from "@/lib/seo/indexnow";

const createInventorySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("NEW_EXPERIENCE"),
    title: z.string().min(3).max(100),
    subtitle: z.string().min(5).max(180),
    description: z.string().min(10).max(800),
    category: z.enum(["MOVIES", "EVENTS", "DINING", "SPORTS", "STAYS", "ACTIVITIES"]),
    subcategory: z.string().min(2).max(60),
    neighborhood: z.string().min(2).max(60),
    moodTags: z.array(z.string()).min(1),
    indicativePriceInr: z.number().int().min(150).max(50000),
    slotLabel: z.string().min(3).max(80),
    startsAt: z.string().datetime(),
    availableUnits: z.number().int().min(1).max(200),
    seatSummary: z.string().max(120).optional(),
  }),
  z.object({
    mode: z.literal("ADD_SLOT"),
    experienceId: z.string().min(1),
    slotLabel: z.string().min(3).max(80),
    startsAt: z.string().datetime(),
    basePriceInr: z.number().int().min(100).max(50000),
    availableUnits: z.number().int().min(1).max(200),
    offerLabel: z.string().max(80).optional(),
    seatSummary: z.string().max(120).optional(),
  }),
]);

type PortalUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Partners only ever see and edit their own venue; admins fall back to the shared direct-merchant desk. */
async function resolvePortalPartner(user: PortalUser) {
  if (user.role === "PARTNER") {
    if (!user.partnerId) return null;
    return prisma.partnerIntegration.findUnique({ where: { id: user.partnerId } });
  }
  return prisma.partnerIntegration.findUnique({ where: { code: "direct-merchant" } });
}

function parseSlotWindow(startsAtIso: string) {
  const startsAt = new Date(startsAtIso);
  const now = Date.now();
  if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() < now + 30 * 60 * 1000) {
    return { error: "Slot start time must be at least 30 minutes from now." as const };
  }
  if (startsAt.getTime() > now + 180 * 24 * 60 * 60 * 1000) {
    return { error: "Slot start time must be within the next 180 days." as const };
  }
  return {
    startsAt,
    endsAt: new Date(startsAt.getTime() + 120 * 60 * 1000),
    expiresAt: startsAt,
  };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (user.role !== "PARTNER" && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Partner or Admin role required to access merchant inventory and payouts." },
        { status: 403 }
      );
    }

    const directPartner = await resolvePortalPartner(user);
    if (!directPartner) {
      return NextResponse.json({ experiences: [], bookings: [], stats: null });
    }

    const [experiences, bookings] = await Promise.all([
      prisma.experienceCatalog.findMany({
        where: { primaryPartnerId: directPartner.id },
        include: {
          liveSlots: {
            where: { partnerId: directPartner.id },
            orderBy: { startsAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.booking.findMany({
        where: { partnerId: directPartner.id },
        include: { experience: true, user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
    const grossSalesInr = confirmedBookings.reduce((sum, b) => sum + b.totalPaidInr, 0);
    const totalCommissionInr = confirmedBookings.reduce((sum, b) => sum + b.commissionInr, 0);
    const netPayoutInr = confirmedBookings.reduce((sum, b) => sum + b.netPartnerPayoutInr, 0);

    return NextResponse.json({
      partner: directPartner,
      experiences,
      bookings,
      stats: {
        listingCount: experiences.length,
        activeSlots: experiences.reduce((acc, e) => acc + e.liveSlots.length, 0),
        confirmedCount: confirmedBookings.length,
        grossSalesInr,
        totalCommissionInr,
        netPayoutInr,
      },
    });
  } catch (error) {
    console.error("Business GET failed:", error);
    return NextResponse.json({ error: "Failed to load partner portal." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "PARTNER" && user.role !== "ADMIN")) {
      return NextResponse.json(
        { error: "Partner or Admin role required to manage inventory." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createInventorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid merchant inventory payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const directPartner = await resolvePortalPartner(user);
    if (!directPartner) {
      return NextResponse.json({ error: "Your account isn't linked to a venue yet. Contact Freezme support." }, { status: 403 });
    }

    const window = parseSlotWindow(parsed.data.startsAt);
    if ("error" in window) {
      return NextResponse.json({ error: window.error }, { status: 400 });
    }
    const { startsAt, endsAt, expiresAt } = window;

    if (parsed.data.mode === "ADD_SLOT") {
      const owned = await prisma.experienceCatalog.findFirst({
        where: { id: parsed.data.experienceId, primaryPartnerId: directPartner.id },
        select: { id: true },
      });
      if (!owned) {
        return NextResponse.json({ error: "You can only add slots to your own listings." }, { status: 403 });
      }
      const slot = await prisma.liveInventorySlot.create({
        data: {
          experienceId: parsed.data.experienceId,
          partnerId: directPartner.id,
          supplierDisplayName: directPartner.name,
          supplierProductRef: `DIR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          slotLabel: parsed.data.slotLabel,
          startsAt,
          endsAt,
          basePriceInr: parsed.data.basePriceInr,
          convenienceFeeInr: 0,
          offerLabel: parsed.data.offerLabel?.trim() || null,
          discountInr: 0,
          finalPriceInr: parsed.data.basePriceInr,
          availableUnits: parsed.data.availableUnits,
          seatSummary: parsed.data.seatSummary || "Direct Confirmed Inventory",
          bookingChannel: "DIRECT_MERCHANT",
          expiresAt,
        },
      });
      await freezmeCache.del("discover:");
      await freezmeCache.del(`live-offers:${parsed.data.experienceId}`);
      return NextResponse.json({ slot }, { status: 201 });
    }

    const hub = MUMBAI_HUBS[parsed.data.neighborhood] ?? MUMBAI_HUBS["Bandra West"];
    const slugBase = parsed.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const suffix = crypto.randomInt(200, 999);
    const freezmeId = `FRZ-MUM-${suffix}`;

    const imageByCategory: Record<string, string> = {
      DINING: "/images/experiences/rooftop-evening.png",
      EVENTS: "/images/experiences/comedy-club.png",
      MOVIES: "/images/experiences/cinema-lounge.png",
      SPORTS: "/images/experiences/karting-arena.png",
      ACTIVITIES: "/images/experiences/kayak-alibaug.png",
      STAYS: "/images/experiences/spa-unwind.png",
    };

    const created = await prisma.experienceCatalog.create({
      data: {
        freezmeId,
        slug: `${slugBase}-${suffix}`,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        description: parsed.data.description,
        category: parsed.data.category as ExperienceCategory,
        subcategory: parsed.data.subcategory,
        moodTags: parsed.data.moodTags,
        vibeKeywords: [parsed.data.neighborhood.toLowerCase(), parsed.data.subcategory.toLowerCase()],
        city: "Mumbai",
        neighborhood: parsed.data.neighborhood,
        address: `${parsed.data.neighborhood}, Mumbai`,
        latitude: hub.lat,
        longitude: hub.lng,
        imageUrl: imageByCategory[parsed.data.category] ?? "/images/experiences/art-cafe.png",
        galleryUrls: [imageByCategory[parsed.data.category] ?? "/images/experiences/art-cafe.png"],
        durationMinutes: 90,
        indicativePriceInr: parsed.data.indicativePriceInr,
        priceTier:
          parsed.data.indicativePriceInr <= 700
            ? PriceTier.BUDGET
            : parsed.data.indicativePriceInr >= 1400
              ? PriceTier.PREMIUM
              : PriceTier.MID,
        minGroupSize: 1,
        maxGroupSize: 8,
        bookingMethod: "UNIFIED_CHECKOUT",
        cancellationPolicy: "All sales are final.",
        refundableUntilHours: 0,
        rating: 0,
        reviewCount: 0,
        primaryPartnerId: directPartner.id,
        externalSupplierRef: `MER-${suffix}`,
        liveSlots: {
          create: {
            partnerId: directPartner.id,
            supplierDisplayName: directPartner.name,
            supplierProductRef: `DIR-${suffix}`,
            slotLabel: parsed.data.slotLabel,
            startsAt,
            endsAt,
            basePriceInr: parsed.data.indicativePriceInr,
            convenienceFeeInr: 0,
            offerLabel: null,
            discountInr: 0,
            finalPriceInr: parsed.data.indicativePriceInr,
            availableUnits: parsed.data.availableUnits,
            seatSummary: parsed.data.seatSummary || "Direct Confirmed Slot",
            bookingChannel: "DIRECT_MERCHANT",
            expiresAt,
          },
        },
      },
      include: { liveSlots: true },
    });

    await freezmeCache.del("discover:");
    void submitUrlsToIndexNow([`/experiences/${created.slug}`, "/mumbai"]);
    return NextResponse.json({ experience: created }, { status: 201 });
  } catch (error) {
    console.error("Business POST failed:", error);
    return NextResponse.json({ error: "Failed to publish merchant experience." }, { status: 500 });
  }
}
