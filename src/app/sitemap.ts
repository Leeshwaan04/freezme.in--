import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";
import { keepListedPlans, listedExperienceIds, listedExperienceWhere } from "@/lib/partners/listed";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/join`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${siteUrl}/explore`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/mumbai`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/itineraries`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/plans`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...["/pricing", "/about", "/contact"].map((path) => ({
      url: `${siteUrl}${path}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...["/terms", "/privacy", "/refund-policy"].map((path) => ({
      url: `${siteUrl}${path}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
  ];

  const guideEntries: MetadataRoute.Sitemap = MUMBAI_GUIDES.map((g) => ({
    url: `${siteUrl}/mumbai/${g.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  try {
    const [experiences, openTables, curatedPlans, listedIds] = await Promise.all([
      // Only experiences a visitor can book; the rest return 404
      prisma.experienceCatalog.findMany({
        where: listedExperienceWhere(),
        select: { slug: true, updatedAt: true },
        orderBy: { rating: "desc" },
      }),
      prisma.groupPlan.findMany({
        where: { isOpenMeetup: true },
        select: { slug: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.itinerary.findMany({
        where: { slug: { not: null } },
        select: { slug: true, createdAt: true, stops: { select: { experienceId: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      listedExperienceIds(),
    ]);
    const itineraries = keepListedPlans(curatedPlans, listedIds);

    const expEntries: MetadataRoute.Sitemap = experiences.map((e) => ({
      url: `${siteUrl}/experiences/${e.slug}`,
      lastModified: e.updatedAt,
      changeFrequency: "daily",
      priority: 0.85,
    }));

    const tableEntries: MetadataRoute.Sitemap = openTables.map((t) => ({
      url: `${siteUrl}/plans/${t.slug}`,
      lastModified: t.createdAt,
      changeFrequency: "hourly",
      priority: 0.8,
    }));

    const itineraryEntries: MetadataRoute.Sitemap = itineraries
      .filter((i): i is typeof i & { slug: string } => Boolean(i.slug))
      .map((i) => ({
        url: `${siteUrl}/itineraries/${i.slug}`,
        lastModified: i.createdAt,
        changeFrequency: "weekly",
        priority: 0.85,
      }));

    return [...staticEntries, ...guideEntries, ...expEntries, ...tableEntries, ...itineraryEntries];
  } catch {
    return [...staticEntries, ...guideEntries];
  }
}
