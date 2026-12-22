import { NextResponse } from "next/server";
import { z } from "zod";
import { LedgerEntryType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, getPassportBalance } from "@/lib/auth";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/razorpay";
import { isSandboxPaymentAllowed } from "@/lib/security/mode";

const upgradeSchema = z.object({
  plan: z.literal("QUARTERLY_299").default("QUARTERLY_299"),
  razorpayOrderId: z.string().optional(),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in required to activate Passport Pro." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = upgradeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid upgrade payload." }, { status: 400 });
    }

    const sandboxAllowed = isSandboxPaymentAllowed();
    if (!sandboxAllowed || parsed.data.razorpayPaymentId) {
      if (
        !parsed.data.razorpayOrderId ||
        !parsed.data.razorpayPaymentId ||
        !parsed.data.razorpaySignature
      ) {
        return NextResponse.json(
          { error: "Verified Razorpay payment is required to activate Passport Pro." },
          { status: 402 }
        );
      }
      const valid = verifyRazorpayPaymentSignature({
        orderId: parsed.data.razorpayOrderId,
        paymentId: parsed.data.razorpayPaymentId,
        signature: parsed.data.razorpaySignature,
      });
      if (!valid) {
        return NextResponse.json({ error: "Invalid Razorpay payment signature." }, { status: 400 });
      }
    }

    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const alreadyPro =
      user.passportProActive && (!user.passportProExpiresAt || user.passportProExpiresAt > new Date());

    const updated = await prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: user.id },
        data: {
          passportProActive: true,
          passportProExpiresAt: expiresAt,
        },
      });

      if (!alreadyPro) {
        await tx.passportLedger.create({
          data: {
            userId: user.id,
            pointsDelta: 250,
            type: LedgerEntryType.BONUS,
            category: "PASSPORT_PRO",
            description: "Passport Pro Quarterly activated (₹299) — ₹0 fees + 2x points unlocked",
          },
        });
      }

      return nextUser;
    });

    const balance = await getPassportBalance(user.id);
    return NextResponse.json({
      passportProActive: updated.passportProActive,
      passportProExpiresAt: updated.passportProExpiresAt?.toISOString() ?? null,
      balance,
      message: alreadyPro
        ? "Passport Pro membership extended for 90 days."
        : "Passport Pro activated! +250 bonus pts & ₹0 convenience fees unlocked.",
    });
  } catch (error) {
    console.error("Passport Pro upgrade failed:", error);
    return NextResponse.json({ error: "Failed to activate Passport Pro." }, { status: 500 });
  }
}
