import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { getDodoCheckoutSession, getDodoPayment, isDodoLiveConfigured } from "@/lib/payments/dodo";
import { activatePassportPro } from "@/lib/payments/passport-pro";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { isE2ETestMode } from "@/lib/security/mode";

const upgradeSchema = z.object({
  plan: z.literal("QUARTERLY_299").default("QUARTERLY_299"),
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

    let paymentRef: string;
    if (isDodoLiveConfigured()) {
      let paymentId = parsed.data.dodoPaymentId;
      if (!paymentId && parsed.data.dodoSessionId) {
        const session = await getDodoCheckoutSession(parsed.data.dodoSessionId);
        paymentId = session.payment_id ?? undefined;
      }
      if (!paymentId) {
        return NextResponse.json(
          { error: "A completed payment is required to activate Passport Pro." },
          { status: 402 }
        );
      }
      const payment = await getDodoPayment(paymentId);
      if (payment.status !== "succeeded" || payment.currency !== "INR" || payment.total_amount < 29900) {
        return NextResponse.json({ error: "Payment could not be verified for ₹299 Passport Pro." }, { status: 402 });
      }
      if (payment.metadata?.type !== "PASSPORT_PRO" || payment.metadata?.userId !== user.id) {
        return NextResponse.json({ error: "This payment is not a Passport Pro payment for your account." }, { status: 403 });
      }
      paymentRef = payment.payment_id;
    } else if (isE2ETestMode()) {
      paymentRef = `e2e_${crypto.randomBytes(6).toString("hex")}`;
    } else {
      return NextResponse.json({ error: "Online payments are temporarily unavailable." }, { status: 503 });
    }

    const pro = await activatePassportPro(user.id, paymentRef);
    void recordAnalyticsEvent({
      eventName: "PASSPORT_PRO_UPGRADED",
      path: "/api/passport/upgrade",
      userId: user.id,
      meta: { alreadyPro: pro.alreadyPro },
    });
    return NextResponse.json({
      ...pro,
      message: pro.alreadyPro
        ? "Passport Pro membership is active."
        : "Passport Pro activated! +250 bonus pts & ₹0 convenience fees unlocked.",
    });
  } catch (error) {
    console.error("Passport Pro upgrade failed:", error);
    return NextResponse.json({ error: "Failed to activate Passport Pro." }, { status: 500 });
  }
}
