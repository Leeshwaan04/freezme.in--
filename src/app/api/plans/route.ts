import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { grantPlanHostCookie } from "@/lib/security/plan-host";
import { submitUrlsToIndexNow } from "@/lib/seo/indexnow";
import { listedExperienceWhere } from "@/lib/partners/listed";

const createPlanSchema = z.object({
  title: z.string().min(3).max(120),
  targetDateLabel: z.string().min(2).max(80).default("This Saturday • 7:00 PM"),
  budgetPerPersonInr: z.number().int().min(300).max(50000).default(2000),
  partySize: z.number().int().min(2).max(20).default(4),
  creatorName: z.string().min(2).max(60).optional(),
  isOpenMeetup: z.boolean().optional(),
  meetupVibe: z.string().max(120).optional(),
  neighborhood: z.string().max(60).optional(),
  itineraryId: z.string().optional(),
  experienceIds: z.array(z.string()).optional(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const openOnly = searchParams.get("openOnly") === "true";

    const plans = await prisma.groupPlan.findMany({
      where: openOnly ? { isOpenMeetup: true } : undefined,
      include: {
        items: {
          include: {
            experience: true,
            votes: true,
          },
        },
        participants: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ isOpenMeetup: "desc" }, { createdAt: "desc" }],
      take: 20,
    });
    return NextResponse.json({ plans });
  } catch (error) {
    console.error("List group plans failed:", error);
    return NextResponse.json({ error: "Failed to load group plans." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid group plan payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const creatorName = parsed.data.creatorName || user?.name || "Mumbai Host";
    const baseSlug = parsed.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 32);
    const slug = `${baseSlug || "mumbai-plan"}-${crypto.randomBytes(2).toString("hex")}`;

    let itemsToCreate: Array<{ experienceId: string; timeSlotLabel: string; notes?: string }> = [];

    if (parsed.data.itineraryId) {
      const itinerary = await prisma.itinerary.findUnique({
        where: { id: parsed.data.itineraryId },
        include: { stops: { orderBy: { stepOrder: "asc" } } },
      });
      if (itinerary) {
        itemsToCreate = itinerary.stops.map((s) => ({
          experienceId: s.experienceId,
          timeSlotLabel: `${s.timeLabel} • ${s.roleLabel}`,
          notes: s.rationale,
        }));
      }
    }

    if (itemsToCreate.length === 0 && parsed.data.experienceIds?.length) {
      itemsToCreate = parsed.data.experienceIds.map((expId, idx) => ({
        experienceId: expId,
        timeSlotLabel: `Option ${idx + 1}`,
      }));
    }

    if (itemsToCreate.length === 0) {
      const defaults = await prisma.experienceCatalog.findMany({
        where: { AND: [listedExperienceWhere()] },
        orderBy: [{ isFeatured: "desc" }, { rating: "desc" }],
        take: 3,
      });
      itemsToCreate = defaults.map((exp, idx) => ({
        experienceId: exp.id,
        timeSlotLabel: `${5 + idx * 2}:00 PM`,
        notes: exp.subtitle,
      }));
    }

    const isOpen = Boolean(parsed.data.isOpenMeetup);
    const guestKey = creatorName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "host";

    const plan = await prisma.groupPlan.create({
      data: {
        slug,
        title: parsed.data.title,
        city: "Mumbai",
        neighborhood: parsed.data.neighborhood ?? "Bandra West",
        targetDateLabel: parsed.data.targetDateLabel,
        budgetPerPersonInr: parsed.data.budgetPerPersonInr,
        partySize: parsed.data.partySize,
        isOpenMeetup: isOpen,
        meetupVibe: isOpen
          ? parsed.data.meetupVibe || "Solo-Friendly · Meet New Mumbai Explorers"
          : null,
        creatorUserId: user?.id ?? null,
        creatorName,
        itineraryId: parsed.data.itineraryId ?? null,
        items: {
          create: itemsToCreate.map((item) => ({
            experienceId: item.experienceId,
            timeSlotLabel: item.timeSlotLabel,
            notes: item.notes,
            addedBy: creatorName,
          })),
        },
        participants: {
          create: {
            userId: user?.id ?? null,
            guestName: creatorName,
            guestKey,
            introNote: isOpen ? "Hosting this open Mumbai table — come say hi!" : "Plan host",
            seatsReserved: 1,
          },
        },
      },
      include: {
        items: {
          include: { experience: true, votes: true },
        },
        participants: true,
      },
    });

    await grantPlanHostCookie(plan.id);
    if (plan.isOpenMeetup) {
      void submitUrlsToIndexNow([`/plans/${plan.slug}`, "/mumbai/solo-meetups"]);
    }
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    console.error("Create group plan failed:", error);
    return NextResponse.json({ error: "Failed to create group plan." }, { status: 500 });
  }
}
