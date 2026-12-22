import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasPlanHostCookie } from "@/lib/security/plan-host";

const patchPlanSchema = z.object({
  status: z.enum(["VOTING", "LOCKED", "BOOKED"]).optional(),
  addExperienceId: z.string().optional(),
  timeSlotLabel: z.string().max(80).optional(),
  addedBy: z.string().max(60).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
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
      return NextResponse.json({ error: "Group plan not found." }, { status: 404 });
    }
    return NextResponse.json({ plan });
  } catch (error) {
    console.error("Fetch group plan failed:", error);
    return NextResponse.json({ error: "Failed to load group plan." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = await req.json();
    const parsed = patchPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid plan update." }, { status: 400 });
    }

    const [plan, user] = await Promise.all([
      prisma.groupPlan.findFirst({
        where: { OR: [{ slug }, { id: slug }] },
      }),
      getCurrentUser(),
    ]);

    if (!plan) {
      return NextResponse.json({ error: "Group plan not found." }, { status: 404 });
    }

    const isHostCookie = await hasPlanHostCookie(plan.id);
    const isCreator = Boolean(user && plan.creatorUserId && user.id === plan.creatorUserId);
    const isAdmin = Boolean(user && user.role === "ADMIN");
    const canManagePlan = isHostCookie || isCreator || isAdmin;

    if (parsed.data.status && !canManagePlan) {
      return NextResponse.json(
        { error: "Only the plan host or creator can lock or change plan status." },
        { status: 403 }
      );
    }

    if (parsed.data.addExperienceId && !canManagePlan && !user) {
      return NextResponse.json(
        { error: "Sign in or host access required to add options to this shortlist." },
        { status: 401 }
      );
    }

    if (parsed.data.addExperienceId) {
      const expExists = await prisma.experienceCatalog.findUnique({
        where: { id: parsed.data.addExperienceId },
        select: { id: true },
      });
      if (!expExists) {
        return NextResponse.json({ error: "Referenced experience does not exist." }, { status: 400 });
      }
      await prisma.groupPlanItem.create({
        data: {
          groupPlanId: plan.id,
          experienceId: parsed.data.addExperienceId,
          timeSlotLabel: parsed.data.timeSlotLabel || "Flexible Evening",
          addedBy: parsed.data.addedBy || user?.name.split(" ")[0] || "Host",
        },
      });
    }

    const updated = await prisma.groupPlan.update({
      where: { id: plan.id },
      data: parsed.data.status ? { status: parsed.data.status } : {},
      include: {
        items: {
          include: { experience: true, votes: true },
        },
        participants: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ plan: updated });
  } catch (error) {
    console.error("Patch group plan failed:", error);
    return NextResponse.json({ error: "Failed to update group plan." }, { status: 500 });
  }
}
