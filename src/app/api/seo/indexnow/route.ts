import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";
import { submitUrlsToIndexNow } from "@/lib/seo/indexnow";
import { listedExperienceWhere } from "@/lib/partners/listed";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin role required." }, { status: 403 });
    }

    const [experiences, openTables] = await Promise.all([
      prisma.experienceCatalog.findMany({ where: listedExperienceWhere(), select: { slug: true } }),
      prisma.groupPlan.findMany({ where: { isOpenMeetup: true }, select: { slug: true }, take: 20 }),
    ]);

    const paths = [
      "/",
      "/mumbai",
      "/itineraries",
      "/plans",
      ...MUMBAI_GUIDES.map((g) => `/mumbai/${g.slug}`),
      ...experiences.map((e) => `/experiences/${e.slug}`),
      ...openTables.map((t) => `/plans/${t.slug}`),
    ];

    const result = await submitUrlsToIndexNow(paths);
    return NextResponse.json({ ok: true, ...result, totalUrls: paths.length });
  } catch {
    return NextResponse.json({ error: "Failed to submit IndexNow URLs." }, { status: 500 });
  }
}
