import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const voteSchema = z.object({
  groupPlanItemId: z.string().min(1),
  voterName: z.string().min(1).max(60),
  sentiment: z.enum(["UP", "LOVE", "VETO"]),
  comment: z.string().max(180).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const rl = checkRateLimit({ req, routeKey: "plan-vote", limit: 40, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const { slug } = await context.params;
    const body = await req.json();
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vote payload." }, { status: 400 });
    }

    const plan = await prisma.groupPlan.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { items: true },
    });
    if (!plan) {
      return NextResponse.json({ error: "Group plan not found." }, { status: 404 });
    }

    const itemExists = plan.items.some((i) => i.id === parsed.data.groupPlanItemId);
    if (!itemExists) {
      return NextResponse.json({ error: "Item does not belong to this plan." }, { status: 400 });
    }

    const voterKey = parsed.data.voterName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");

    await prisma.groupPlanVote.upsert({
      where: {
        groupPlanItemId_voterKey: {
          groupPlanItemId: parsed.data.groupPlanItemId,
          voterKey,
        },
      },
      update: {
        voterName: parsed.data.voterName.trim(),
        sentiment: parsed.data.sentiment,
        comment: parsed.data.comment ?? null,
      },
      create: {
        groupPlanItemId: parsed.data.groupPlanItemId,
        voterName: parsed.data.voterName.trim(),
        voterKey,
        sentiment: parsed.data.sentiment,
        comment: parsed.data.comment ?? null,
      },
    });

    const refreshed = await prisma.groupPlan.findUnique({
      where: { id: plan.id },
      include: {
        items: {
          include: { experience: true, votes: true },
        },
        participants: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ plan: refreshed });
  } catch (error) {
    console.error("Vote failed:", error);
    return NextResponse.json({ error: "Failed to record vote." }, { status: 500 });
  }
}
