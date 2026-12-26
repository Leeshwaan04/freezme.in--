import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getLiveComparedOffers } from "@/lib/partners/registry";
import { listedExperienceWhere } from "@/lib/partners/listed";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const experience = await prisma.experienceCatalog.findFirst({
      where: { OR: [{ id }, { freezmeId: id }, { slug: id }], AND: [listedExperienceWhere()] },
      select: { id: true, freezmeId: true, title: true, indicativePriceInr: true },
    });

    if (!experience) {
      return NextResponse.json({ error: "Experience not found." }, { status: 404 });
    }

    const comparison = await getLiveComparedOffers(experience.id);
    return NextResponse.json({
      experienceId: experience.id,
      freezmeId: experience.freezmeId,
      title: experience.title,
      indicativePriceInr: experience.indicativePriceInr,
      ...comparison,
    });
  } catch (error) {
    console.error("Live offers comparison failed:", error);
    return NextResponse.json({ error: "Failed to fetch live partner offers." }, { status: 500 });
  }
}
