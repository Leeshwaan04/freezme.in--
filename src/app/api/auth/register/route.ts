import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createUserSession,
  getPassportBalance,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import { LedgerEntryType, UserRole } from "@prisma/client";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  phone: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "auth-register", limit: 15, windowMs: 15 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid registration input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name.trim(),
        email,
        passwordHash: hashPassword(parsed.data.password),
        role: UserRole.CONSUMER,
        phone: parsed.data.phone ?? null,
        preferenceProfile: {
          create: {
            preferredMoods: ["date-night", "fun-with-friends"],
            preferredCategories: ["DINING", "EVENTS", "ACTIVITIES"],
            preferredNeighborhoods: ["Bandra West", "Lower Parel"],
            minBudgetInr: 800,
            maxBudgetInr: 3500,
            preferredRadiusKm: 10,
            typicalGroupSize: 2,
          },
        },
        passportEntries: {
          create: {
            pointsDelta: 500,
            type: LedgerEntryType.BONUS,
            category: "ONBOARDING",
            description: "Welcome bonus — Freezme Passport Mumbai",
          },
        },
      },
      include: { preferenceProfile: true },
    });

    const { rawToken, expiresAt } = await createUserSession(user.id);
    await setSessionCookie(rawToken, expiresAt);
    const passportBalance = await getPassportBalance(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        passportBalance,
        passportProActive: user.passportProActive,
        passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
        preferenceProfile: user.preferenceProfile,
      },
    });
  } catch (error) {
    console.error("Register failed:", error);
    return NextResponse.json({ error: "Failed to register user." }, { status: 500 });
  }
}
