import { NextResponse } from "next/server";
import { z } from "zod";
import { PartnerStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { freezmeCache } from "@/lib/cache";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("TOGGLE_PARTNER"),
    partnerId: z.string().min(1),
    status: z.enum(["ACTIVE", "DEGRADED", "PAUSED"]),
  }),
  z.object({
    action: z.literal("CREATE_COUPON"),
    code: z.string().min(3).max(20),
    title: z.string().min(4).max(100),
    discountType: z.enum(["FLAT", "PERCENT"]),
    discountValue: z.number().int().min(5).max(5000),
    maxDiscountInr: z.number().int().min(50).max(5000),
    minSpendInr: z.number().int().min(0).max(20000),
  }),
]);

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin role required to inspect marketplace telemetry and partner controls." },
        { status: 403 }
      );
    }

    const [
      partners,
      catalogCount,
      liveSlotCount,
      bookings,
      coupons,
      recentSearches,
      waitlistCount,
      merchantLeadCount,
      itineraryCount,
      groupPlanCount,
      analyticsGroups,
    ] = await Promise.all([
      prisma.partnerIntegration.findMany({
        include: {
          _count: { select: { catalogExperiences: true, liveSlots: true, bookings: true } },
        },
        orderBy: { supplyStage: "asc" },
      }),
      prisma.experienceCatalog.count(),
      prisma.liveInventorySlot.count({ where: { expiresAt: { gt: new Date() } } }),
      prisma.booking.findMany({
        include: { experience: { select: { title: true, freezmeId: true } }, partner: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.searchLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
      prisma.earlyAccessLead.count(),
      prisma.merchantLead.count(),
      prisma.itinerary.count(),
      prisma.groupPlan.count(),
      prisma.analyticsEvent.groupBy({
        by: ["eventName"],
        _count: { _all: true },
      }),
    ]);

    const analyticsFunnel: Record<string, number> = {};
    for (const row of analyticsGroups) {
      analyticsFunnel[row.eventName] = row._count._all;
    }

    const gmvInr = bookings
      .filter((b) => b.status === "CONFIRMED")
      .reduce((sum, b) => sum + b.totalPaidInr, 0);
    const commissionInr = bookings
      .filter((b) => b.status === "CONFIRMED")
      .reduce((sum, b) => sum + b.commissionInr, 0);

    return NextResponse.json({
      partners,
      tiers: {
        catalogCount,
        liveSlotCount,
        transactionCount: bookings.length,
      },
      validationMetrics: {
        waitlistCount,
        merchantLeadCount,
        itineraryCount,
        groupPlanCount,
        searchLogCount: recentSearches.length,
        gmvInr,
        commissionInr,
      },
      recentBookings: bookings,
      coupons,
      recentSearches,
      analyticsFunnel,
    });
  } catch (error) {
    console.error("Admin overview failed:", error);
    return NextResponse.json({ error: "Failed to load admin overview." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin role required. Click Demo Admin Login to modify platform settings." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = adminActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid admin action." }, { status: 400 });
    }

    if (parsed.data.action === "TOGGLE_PARTNER") {
      const updated = await prisma.partnerIntegration.update({
        where: { id: parsed.data.partnerId },
        data: {
          status: parsed.data.status as PartnerStatus,
          lastHealthCheckAt: new Date(),
        },
      });
      await freezmeCache.del("live-offers:");
      await freezmeCache.del("discover:");
      return NextResponse.json({ partner: updated });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: parsed.data.code.toUpperCase().trim(),
        title: parsed.data.title,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        maxDiscountInr: parsed.data.maxDiscountInr,
        minSpendInr: parsed.data.minSpendInr,
        isActive: true,
        expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (error) {
    console.error("Admin POST failed:", error);
    return NextResponse.json({ error: "Admin action failed." }, { status: 500 });
  }
}
