import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { verifiedPartnerWhere } from "@/lib/partners/verified";
import { LINKED_FREEZME_IDS, MIN_LISTED_STOPS } from "@/lib/partners/external-listings";

/**
 * An experience is listed when a visitor can actually book it: it has a real link-out, or a
 * verified venue has open slots on Freezme. Everything that shows experiences uses this.
 */
export function listedExperienceWhere(now: Date = new Date()): Prisma.ExperienceCatalogWhereInput {
  return {
    OR: [
      { freezmeId: { in: LINKED_FREEZME_IDS } },
      {
        liveSlots: {
          some: {
            availableUnits: { gt: 0 },
            expiresAt: { gt: now },
            startsAt: { gt: now },
            partner: verifiedPartnerWhere,
          },
        },
      },
    ],
  };
}

/** Ids of every experience a visitor can book right now. */
export async function listedExperienceIds(now: Date = new Date()): Promise<Set<string>> {
  const rows = await prisma.experienceCatalog.findMany({
    where: listedExperienceWhere(now),
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

/**
 * Drops stops that can't be booked from curated plans, and drops plans left with fewer than
 * MIN_LISTED_STOPS stops. Generated plans are only ever built from listed experiences.
 */
export function keepListedPlans<
  T extends {
    estimatedTotalInr?: number;
    stops: Array<{ experienceId: string; estimatedCostInr?: number }>;
  },
>(plans: T[], listedIds: Set<string>): T[] {
  const kept: T[] = [];
  for (const plan of plans) {
    const stops = plan.stops.filter((s) => listedIds.has(s.experienceId));
    if (stops.length < MIN_LISTED_STOPS) continue;
    if (stops.length === plan.stops.length) {
      kept.push(plan);
      continue;
    }
    // Some stops went: the total must only count what is left
    const total = stops.reduce((sum, s) => sum + (s.estimatedCostInr ?? 0), 0);
    kept.push({
      ...plan,
      stops,
      ...(plan.estimatedTotalInr !== undefined ? { estimatedTotalInr: total } : {}),
    });
  }
  return kept;
}
