import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { discoverExperiences } from "@/lib/search/discovery";
import { HomeExperienceOS } from "@/components/HomeExperienceOS";
import type { DiscoveredExperience, GroupPlanData, ItineraryData } from "@/lib/client-types";
import { keepListedPlans, listedExperienceIds } from "@/lib/partners/listed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plan an evening",
  description:
    "Plan a Mumbai evening around your budget and group: dining, comedy, games and weekend plans, with links to book at the venue.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string; q?: string }>;
}) {
  const resolvedSearch = await searchParams;
  const initialPrompt = resolvedSearch.prompt?.trim() || undefined;
  const initialQuery = resolvedSearch.q?.trim() || undefined;

  let initialItinerary: ItineraryData | null = null;
  let initialExperiences: DiscoveredExperience[] = [];
  let initialOpenTables: GroupPlanData[] = [];

  try {
    const user = await getCurrentUser();
    const [discoverResult, latestItinerary, openTables] = await Promise.all([
      discoverExperiences({
        q: initialQuery,
        radiusKm: 25,
        userId: user?.id,
        logSearch: false,
      }),
      // Only curated plans (they have a public slug). Plans generated from a visitor's
      // prompt are private to that visitor and must never become everyone's homepage.
      Promise.all([
        prisma.itinerary.findMany({
          where: { slug: { not: null } },
          include: {
            stops: {
              include: { experience: true, slot: true },
              orderBy: { stepOrder: "asc" },
            },
          },
          orderBy: { createdAt: "asc" },
          take: 12,
        }),
        listedExperienceIds(),
      ]).then(([curated, listedIds]) => keepListedPlans(curated, listedIds)[0] ?? null),
      prisma.groupPlan.findMany({
        where: { isOpenMeetup: true },
        include: {
          items: {
            include: { experience: true, votes: true },
          },
          participants: {
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
    ]);

    initialExperiences = discoverResult.items as DiscoveredExperience[];
    initialOpenTables = openTables.map((plan) => ({
      id: plan.id,
      slug: plan.slug,
      title: plan.title,
      city: plan.city,
      neighborhood: plan.neighborhood,
      targetDateLabel: plan.targetDateLabel,
      budgetPerPersonInr: plan.budgetPerPersonInr,
      partySize: plan.partySize,
      isOpenMeetup: plan.isOpenMeetup,
      meetupVibe: plan.meetupVibe,
      meetingPointNote: plan.meetingPointNote,
      creatorName: plan.creatorName,
      itineraryId: plan.itineraryId,
      status: plan.status,
      createdAt: plan.createdAt.toISOString(),
      items: plan.items.map((item) => ({
        id: item.id,
        groupPlanId: item.groupPlanId,
        experienceId: item.experienceId,
        timeSlotLabel: item.timeSlotLabel,
        notes: item.notes,
        addedBy: item.addedBy,
        experience: {
          id: item.experience.id,
          freezmeId: item.experience.freezmeId,
          slug: item.experience.slug,
          title: item.experience.title,
          subtitle: item.experience.subtitle,
          description: item.experience.description,
          category: item.experience.category,
          subcategory: item.experience.subcategory,
          moodTags: item.experience.moodTags,
          neighborhood: item.experience.neighborhood,
          address: item.experience.address,
          imageUrl: item.experience.imageUrl,
          durationMinutes: item.experience.durationMinutes,
          indicativePriceInr: item.experience.indicativePriceInr,
          cancellationPolicy: item.experience.cancellationPolicy,
          refundableUntilHours: item.experience.refundableUntilHours,
          rating: item.experience.rating,
          reviewCount: item.experience.reviewCount,
        },
        votes: item.votes.map((v) => ({
          id: v.id,
          groupPlanItemId: v.groupPlanItemId,
          voterName: v.voterName,
          voterKey: v.voterKey,
          sentiment: v.sentiment,
          comment: v.comment,
          createdAt: v.createdAt.toISOString(),
        })),
      })),
      participants: plan.participants.map((p) => ({
        id: p.id,
        groupPlanId: p.groupPlanId,
        guestName: p.guestName,
        guestKey: p.guestKey,
        introNote: p.introNote,
        seatsReserved: p.seatsReserved,
        createdAt: p.createdAt.toISOString(),
      })),
    }));

    if (latestItinerary) {
      initialItinerary = {
        id: latestItinerary.id,
        title: latestItinerary.title,
        prompt: latestItinerary.prompt,
        city: latestItinerary.city,
        mood: latestItinerary.mood,
        partySize: latestItinerary.partySize,
        budgetInr: latestItinerary.budgetInr,
        estimatedTotalInr: latestItinerary.estimatedTotalInr,
        llmProvider: latestItinerary.llmProvider,
        isLiveVerified: latestItinerary.isLiveVerified,
        summary: latestItinerary.summary,
        createdAt: latestItinerary.createdAt.toISOString(),
        stops: latestItinerary.stops.map((s) => ({
          id: s.id,
          stepOrder: s.stepOrder,
          timeLabel: s.timeLabel,
          roleLabel: s.roleLabel,
          experienceId: s.experienceId,
          slotId: s.slotId,
          estimatedCostInr: s.estimatedCostInr,
          rationale: s.rationale,
          experience: {
            id: s.experience.id,
            freezmeId: s.experience.freezmeId,
            slug: s.experience.slug,
            title: s.experience.title,
            subtitle: s.experience.subtitle,
            description: s.experience.description,
            category: s.experience.category,
            subcategory: s.experience.subcategory,
            moodTags: s.experience.moodTags,
            neighborhood: s.experience.neighborhood,
            address: s.experience.address,
            imageUrl: s.experience.imageUrl,
            durationMinutes: s.experience.durationMinutes,
            indicativePriceInr: s.experience.indicativePriceInr,
            cancellationPolicy: s.experience.cancellationPolicy,
            refundableUntilHours: s.experience.refundableUntilHours,
            rating: s.experience.rating,
            reviewCount: s.experience.reviewCount,
          },
          slot: s.slot
            ? {
                id: s.slot.id,
                slotLabel: s.slot.slotLabel,
                supplierDisplayName: s.slot.supplierDisplayName,
                finalPriceInr: s.slot.finalPriceInr,
                availableUnits: s.slot.availableUnits,
              }
            : null,
        })),
      };
    }
  } catch {
    // Graceful client fallback if database isn't reachable during build/cold start
  }

  return (
    <HomeExperienceOS
      initialItinerary={initialItinerary}
      initialExperiences={initialExperiences}
      initialOpenTables={initialOpenTables}
      initialPrompt={initialPrompt}
      initialQuery={initialQuery}
    />
  );
}
