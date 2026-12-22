import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";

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
      url: `${siteUrl}/mumbai`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${siteUrl}/itineraries`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/compare-fees`,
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
    {
      url: `${siteUrl}/architecture`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
  ];

  const guideEntries: MetadataRoute.Sitemap = MUMBAI_GUIDES.map((g) => ({
    url: `${siteUrl}/mumbai/${g.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  try {
    const [experiences, openTables, itineraries] = await Promise.all([
      prisma.experienceCatalog.findMany({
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
        select: { slug: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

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
      .filter((i): i is { slug: string; createdAt: Date } => Boolean(i.slug))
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
