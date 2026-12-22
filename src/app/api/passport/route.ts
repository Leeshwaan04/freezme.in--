import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, getPassportBalance } from "@/lib/auth";
import { freezmeCache } from "@/lib/cache";

const prefSchema = z.object({
  preferredMoods: z.array(z.string()).min(1).max(6),
  preferredCategories: z.array(z.string()).min(1).max(6),
  preferredNeighborhoods: z.array(z.string()).min(1).max(8),
  minBudgetInr: z.number().int().min(200).max(50000),
  maxBudgetInr: z.number().int().min(500).max(100000),
  preferredRadiusKm: z.number().min(2).max(50),
  typicalGroupSize: z.number().int().min(1).max(12),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, balance: 0, ledger: [], preferenceProfile: null });
  }

  const [balance, ledger, preferenceProfile] = await Promise.all([
    getPassportBalance(user.id),
    prisma.passportLedger.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.customerPreferenceProfile.findUnique({ where: { userId: user.id } }),
  ]);

  const tier = user.passportProActive
    ? "Passport Pro"
    : balance >= 1500
      ? "Curator"
      : balance >= 700
        ? "Insider"
        : "Explorer";

  return NextResponse.json({
    authenticated: true,
    balance,
    tier,
    passportProActive: user.passportProActive,
    passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
    ledger,
    preferenceProfile,
  });
}

export async function PUT(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to save your preference graph." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = prefSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preference fields." }, { status: 400 });
    }

    const updated = await prisma.customerPreferenceProfile.upsert({
      where: { userId: user.id },
      update: parsed.data,
      create: {
        userId: user.id,
        ...parsed.data,
      },
    });

    await freezmeCache.del("discover:");
    return NextResponse.json({ preferenceProfile: updated });
  } catch (error) {
    console.error("Update preferences failed:", error);
    return NextResponse.json({ error: "Failed to save preference profile." }, { status: 500 });
  }
}
