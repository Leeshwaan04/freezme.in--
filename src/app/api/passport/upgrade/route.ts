import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/razorpay";
import { getDodoCheckoutSession, getDodoPayment, isDodoLiveConfigured } from "@/lib/payments/dodo";
import { activatePassportPro } from "@/lib/payments/passport-pro";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { isSandboxPaymentAllowed } from "@/lib/security/mode";

const upgradeSchema = z.object({
  plan: z.literal("QUARTERLY_299").default("QUARTERLY_299"),
  razorpayOrderId: z.string().optional(),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
  dodoSessionId: z.string().optional(),
  dodoPaymentId: z.string().optional(),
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

    if (parsed.data.dodoPaymentId || parsed.data.dodoSessionId || isDodoLiveConfigured()) {
      if (!sandboxAllowed || parsed.data.dodoPaymentId || parsed.data.dodoSessionId) {
        let paymentId = parsed.data.dodoPaymentId;
        if (!paymentId && parsed.data.dodoSessionId) {
          const session = await getDodoCheckoutSession(parsed.data.dodoSessionId);
          paymentId = session.payment_id ?? undefined;
        }
        if (!paymentId) {
          return NextResponse.json(
            { error: "Verified Dodo payment is required to activate Passport Pro." },
            { status: 402 }
          );
        }
        const payment = await getDodoPayment(paymentId);
        if (
          payment.status !== "succeeded" ||
          payment.currency !== "INR" ||
          payment.total_amount < 29900
        ) {
          return NextResponse.json(
            { error: "Dodo payment could not be verified for ₹299 Passport Pro." },
            { status: 402 }
          );
        }
        if (payment.metadata?.userId && payment.metadata.userId !== user.id) {
          return NextResponse.json({ error: "Payment belongs to another account." }, { status: 403 });
        }
      }
    } else if (!sandboxAllowed || parsed.data.razorpayPaymentId) {
      if (
        !parsed.data.razorpayOrderId ||
        !parsed.data.razorpayPaymentId ||
        !parsed.data.razorpaySignature
      ) {
        return NextResponse.json(
          { error: "Verified payment is required to activate Passport Pro." },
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

    const pro = await activatePassportPro(user.id);
    void recordAnalyticsEvent({
      eventName: "PASSPORT_PRO_UPGRADED",
      path: "/api/passport/upgrade",
      userId: user.id,
      meta: { alreadyPro: pro.alreadyPro },
    });
    return NextResponse.json({
      ...pro,
      message: pro.alreadyPro
        ? "Passport Pro membership extended for 90 days."
        : "Passport Pro activated! +250 bonus pts & ₹0 convenience fees unlocked.",
    });
  } catch (error) {
    console.error("Passport Pro upgrade failed:", error);
    return NextResponse.json({ error: "Failed to activate Passport Pro." }, { status: 500 });
  }
}
