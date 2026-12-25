import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LedgerEntryType, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  createUserSession,
  getPassportBalance,
  hashPassword,
  isAdminEmail,
  resolveEffectiveRole,
  setSessionCookie,
} from "@/lib/auth";
import { verifyEmailOtpHash } from "@/lib/auth-otp";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const verifyOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  name: z.string().min(2).max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "auth-otp-verify", limit: 12, windowMs: 10 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter your email and valid 6-digit code." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const challenge = await prisma.emailOtpChallenge.findFirst({
      where: {
        email,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge || challenge.attempts >= 5) {
      return NextResponse.json(
        { error: "Verification code expired or too many attempts. Request a new code." },
        { status: 400 }
      );
    }

    const valid = verifyEmailOtpHash(email, parsed.data.code, challenge.codeHash);
    if (!valid) {
      await prisma.emailOtpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: "Incorrect 6-digit verification code." }, { status: 401 });
    }

    await prisma.emailOtpChallenge.update({
      where: { id: challenge.id },
      data: { consumed: true },
    });

    let user = await prisma.user.findUnique({
      where: { email },
      include: { preferenceProfile: true, partner: true },
    });

    let isNewAccount = false;
    if (!user) {
      isNewAccount = true;
      const derivedName =
        parsed.data.name?.trim() ||
        email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .slice(0, 60) ||
        "Mumbai Explorer";

      user = await prisma.user.create({
        data: {
          name: derivedName,
          email,
          passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
          role: isAdminEmail(email) ? UserRole.ADMIN : UserRole.CONSUMER,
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
              description: "Welcome bonus — Freezme Passport",
            },
          },
        },
        include: { preferenceProfile: true, partner: true },
      });
    }

    const { rawToken, expiresAt } = await createUserSession(user.id);
    await setSessionCookie(rawToken, expiresAt);
    const passportBalance = await getPassportBalance(user.id);

    void recordAnalyticsEvent({
      eventName: "OTP_LOGIN_VERIFIED",
      path: "/api/auth/otp/verify",
      userId: user.id,
      meta: { isNewAccount },
    });

    return NextResponse.json({
      isNewAccount,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: resolveEffectiveRole(user.email, user.role),
        partnerId: user.partnerId,
        partnerName: user.partner?.name ?? null,
        passportBalance,
        passportProActive: user.passportProActive,
        passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
        preferenceProfile: user.preferenceProfile,
      },
    });
  } catch (error) {
    console.error("OTP verification failed:", error);
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
