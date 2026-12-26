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
      where: {
        OR: [{ id }, { freezmeId: id }, { slug: id }],
        AND: [listedExperienceWhere()],
      },
      include: {
        primaryPartner: true,
        outgoingEdges: {
          where: { toExperience: listedExperienceWhere() },
          include: { toExperience: true },
          orderBy: { weight: "desc" },
        },
      },
    });

    if (!experience) {
      return NextResponse.json({ error: "Experience not found." }, { status: 404 });
    }

    const liveComparison = await getLiveComparedOffers(experience.id);

    return NextResponse.json({
      experience,
      liveOffers: liveComparison.offers,
      fromCache: liveComparison.fromCache,
      checkedAt: liveComparison.checkedAt,
    });
  } catch (error) {
    console.error("Experience detail failed:", error);
    return NextResponse.json({ error: "Failed to load experience." }, { status: 500 });
  }
}
