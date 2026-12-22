import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateSixDigitOtp, hashEmailOtp } from "@/lib/auth-otp";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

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
    const code = generateSixDigitOtp();
    const codeHash = hashEmailOtp(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.emailOtpChallenge.create({
      data: {
        email,
        codeHash,
        expiresAt,
      },
    });

    const delivery = await sendTransactionalEmail({
      to: email,
      subject: `${code} is your Freezme Mumbai sign-in code`,
      html: `<div style="font-family:sans-serif;max-width:480px;padding:16px;color:#141312;">
        <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D94E28;"><strong>FREEZME MUMBAI · INSTANT ACCESS</strong></p>
        <h2 style="margin:8px 0;">Your verification code: <span style="letter-spacing:0.15em;">${code}</span></h2>
        <p style="font-size:14px;color:#5A544C;">Enter this 6-digit code in checkout or Sign In to unlock your 10-minute ticket hold and Freezme Passport rewards. Expires in 10 minutes.</p>
      </div>`,
    });

    return NextResponse.json({
      ok: true,
      emailSent: delivery.sent,
      expiresInSeconds: 600,
      message: delivery.sent
        ? `6-digit sign-in code sent to ${email}. Check your inbox!`
        : `Code generated for ${email}. Configure RESEND_API_KEY in live environments for email delivery.`,
    });
  } catch (error) {
    console.error("OTP request failed:", error);
    return NextResponse.json({ error: "Failed to issue verification code." }, { status: 500 });
  }
}
