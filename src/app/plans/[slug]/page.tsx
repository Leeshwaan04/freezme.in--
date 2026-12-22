import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { GroupPlanDetailClient } from "@/components/GroupPlanDetailClient";
import type { GroupPlanData } from "@/lib/client-types";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const siteUrl = getSiteUrl();

  const plan = await prisma.groupPlan.findFirst({
    where: { OR: [{ slug }, { id: slug }] },
    include: {
      items: { include: { experience: true } },
      participants: true,
    },
  });

  if (!plan) {
    return {
      title: "Group Plan Not Found",
      robots: { index: false, follow: false },
    };
  }

  const claimedSeats = plan.participants.reduce((sum, p) => sum + p.seatsReserved, 0);
  const seatsOpen = Math.max(0, plan.partySize - claimedSeats);
  const leadExperience = plan.items[0]?.experience;
  const hood = plan.neighborhood || leadExperience?.neighborhood || "Mumbai";
  const imageUrl = leadExperience?.imageUrl || "/images/experiences/rooftop-date.png";

  const title =
    plan.isOpenMeetup && seatsOpen > 0
      ? `${plan.title} · ${seatsOpen} seats open · ₹${plan.budgetPerPersonInr.toLocaleString("en-IN")}/pp`
      : `${plan.title} · Vote & Plan Together · Freezme Mumbai`;

  const description = `${plan.targetDateLabel} in ${hood}, Mumbai · Host ${plan.creatorName}. ${
    plan.meetupVibe || "Join or vote on shortlisted Mumbai experiences on Freezme."
  }`;

  const canonical = `${siteUrl}/plans/${plan.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      siteName: "Freezme Mumbai",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: `${plan.title} — ${hood}, Mumbai`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function GroupPlanDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const plan = await prisma.groupPlan.findFirst({
    where: { OR: [{ slug }, { id: slug }] },
    include: {
      items: {
        include: {
          experience: true,
          votes: { orderBy: { createdAt: "desc" } },
        },
      },
      participants: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!plan) {
    notFound();
  }

  const serializedPlan: GroupPlanData = {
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
    participants: plan.participants.map((p) => ({
      id: p.id,
      groupPlanId: p.groupPlanId,
      guestName: p.guestName,
      guestKey: p.guestKey,
      introNote: p.introNote,
      seatsReserved: p.seatsReserved,
      createdAt: p.createdAt.toISOString(),
    })),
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
  };

  return <GroupPlanDetailClient slug={slug} initialPlan={serializedPlan} />;
}
