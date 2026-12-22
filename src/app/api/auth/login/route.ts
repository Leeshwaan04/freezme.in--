import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createUserSession,
  getPassportBalance,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { isDemoModeEnabled } from "@/lib/security/mode";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const loginSchema = z.union([
  z.object({
    demoRole: z.enum(["CONSUMER", "PARTNER", "ADMIN"]),
  }),
  z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
]);

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "auth-login", limit: 40, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid credentials payload." }, { status: 400 });
    }

    let user;
    if ("demoRole" in parsed.data) {
      if (!isDemoModeEnabled()) {
        return NextResponse.json(
          { error: "Demo persona login is disabled in strict production mode." },
          { status: 403 }
        );
      }

      const demoEmail =
        parsed.data.demoRole === "ADMIN"
          ? "admin@freezme.in"
          : parsed.data.demoRole === "PARTNER"
            ? "partner@bayside.in"
            : "aarav@freezme.in";
      user = await prisma.user.findUnique({
        where: { email: demoEmail },
        include: { preferenceProfile: true, partner: true },
      });
      if (!user) {
        return NextResponse.json({ error: "Demo account not seeded yet." }, { status: 404 });
      }
    } else {
      const email = parsed.data.email.toLowerCase().trim();
      user = await prisma.user.findUnique({
        where: { email },
        include: { preferenceProfile: true, partner: true },
      });
      if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
        return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
      }
    }

    const { rawToken, expiresAt } = await createUserSession(user.id);
    await setSessionCookie(rawToken, expiresAt);
    const passportBalance = await getPassportBalance(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        partnerId: user.partnerId,
        partnerName: user.partner?.name ?? null,
        passportBalance,
        passportProActive: user.passportProActive,
        passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
        preferenceProfile: user.preferenceProfile,
      },
    });
  } catch (error) {
    console.error("Login failed:", error);
    return NextResponse.json({ error: "Authentication failed." }, { status: 500 });
  }
}
