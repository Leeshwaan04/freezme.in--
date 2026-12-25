import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateSixDigitOtp, hashEmailOtp } from "@/lib/auth-otp";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { isE2ETestMode } from "@/lib/security/mode";

// Shared (database-backed) limits so they hold across serverless instances.
const MAX_CODES_PER_EMAIL_PER_10_MIN = 3;
const MAX_CODES_GLOBAL_PER_HOUR = 300;

const requestOtpSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "auth-otp-req", limit: 6, windowMs: 10 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase().trim();

    if (!isE2ETestMode()) {
      const [recentForEmail, recentGlobal] = await Promise.all([
        prisma.emailOtpChallenge.count({
          where: { email, createdAt: { gt: new Date(Date.now() - 10 * 60 * 1000) } },
        }),
        prisma.emailOtpChallenge.count({
          where: { createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
        }),
      ]);
      if (recentForEmail >= MAX_CODES_PER_EMAIL_PER_10_MIN) {
        return NextResponse.json(
          { error: "A code was already sent to this email. Please check your inbox (and spam) or try again in a few minutes." },
          { status: 429 }
        );
      }
      if (recentGlobal >= MAX_CODES_GLOBAL_PER_HOUR) {
        return NextResponse.json(
          { error: "Sign-in is very busy right now. Please try again shortly." },
          { status: 429 }
        );
      }
    }

    const code = generateSixDigitOtp();
    const codeHash = hashEmailOtp(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const challenge = await prisma.emailOtpChallenge.create({
      data: {
        email,
        codeHash,
        expiresAt,
      },
    });

    const delivery = isE2ETestMode()
      ? { sent: true }
      : await sendTransactionalEmail({
          to: email,
          subject: `${code} is your Freezme sign-in code`,
          html: `<div style="font-family:sans-serif;max-width:480px;padding:16px;color:#141312;">
        <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D94E28;"><strong>FREEZME MUMBAI</strong></p>
        <h2 style="margin:8px 0;">Your sign-in code: <span style="letter-spacing:0.15em;">${code}</span></h2>
        <p style="font-size:14px;color:#5A544C;">Enter this 6-digit code to sign in to Freezme. It expires in 10 minutes. If you didn't ask for it, you can ignore this email.</p>
      </div>`,
        });

    if (!delivery.sent) {
      // Never leave a usable challenge behind for an email we could not deliver.
      await prisma.emailOtpChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      return NextResponse.json(
        { error: "We couldn't send your sign-in code right now. Please try again in a moment." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      expiresInSeconds: 600,
      message: `We sent a 6-digit code to ${email}. It expires in 10 minutes.`,
    });
  } catch (error) {
    console.error("OTP request failed:", error);
    return NextResponse.json({ error: "Failed to issue verification code." }, { status: 500 });
  }
}
