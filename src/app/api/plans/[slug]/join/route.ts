import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const joinSchema = z.object({
  guestName: z.string().min(2).max(60),
  introNote: z.string().max(180).optional(),
  seatsReserved: z.number().int().min(1).max(3).default(1),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const rl = checkRateLimit({ req, routeKey: "plan-join", limit: 30, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const { slug } = await context.params;
    const body = await req.json();
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please share your name (at least 2 characters) to claim a seat." },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const plan = await prisma.groupPlan.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { participants: true },
    });

    if (!plan) {
      return NextResponse.json({ error: "Table / plan not found." }, { status: 404 });
    }

    const guestName = parsed.data.guestName.trim();
    const guestKey = guestName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const existingMember = plan.participants.find((p) => p.guestKey === guestKey);

    const currentlyFilled = plan.participants.reduce((sum, p) => sum + p.seatsReserved, 0);
    const additionalSeats = existingMember
      ? Math.max(0, parsed.data.seatsReserved - existingMember.seatsReserved)
      : parsed.data.seatsReserved;

    if (currentlyFilled + additionalSeats > plan.partySize) {
      return NextResponse.json(
        {
          error: `Only ${Math.max(0, plan.partySize - currentlyFilled)} seat(s) left at this table.`,
        },
        { status: 400 }
      );
    }

    await prisma.groupPlanParticipant.upsert({
      where: {
        groupPlanId_guestKey: {
          groupPlanId: plan.id,
          guestKey,
        },
      },
      update: {
        guestName,
        introNote: parsed.data.introNote?.trim() || null,
        seatsReserved: parsed.data.seatsReserved,
      },
      create: {
        groupPlanId: plan.id,
        userId: user?.id ?? null,
        guestName,
        guestKey,
        introNote: parsed.data.introNote?.trim() || null,
        seatsReserved: parsed.data.seatsReserved,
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
    console.error("Join social table failed:", error);
    return NextResponse.json({ error: "Failed to join table." }, { status: 500 });
  }
}
