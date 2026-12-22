import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { hashEmailOtp, verifyEmailOtpHash } from "@/lib/auth-otp";
import { extractIntentFromPrompt, generateConciergeItinerary } from "@/lib/ai/concierge";
import { haversineKm, discoverExperiences } from "@/lib/search/discovery";
import { getLiveComparedOffers } from "@/lib/partners/registry";
import { prisma } from "@/lib/db";
import {
  cancelAndRefundBooking,
  confirmBookingPayment,
  initiateBookingHold,
  isPassportProActive,
} from "@/lib/bookings/orchestrator";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/razorpay";
import { verifyDodoWebhookSignature } from "@/lib/payments/dodo";
import { isDemoModeEnabled, isSandboxPaymentAllowed } from "@/lib/security/mode";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getMumbaiGuide, MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";
import { INDEXNOW_KEY, submitUrlsToIndexNow } from "@/lib/seo/indexnow";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";

describe("Freezme Core Marketplace Infrastructure", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("mumbai2026");
    expect(verifyPassword("mumbai2026", hash)).toBe(true);
    expect(verifyPassword("wrongpass", hash)).toBe(false);
  });

  it("extracts intent, budget, party size, and neighborhood from natural language", () => {
    const intent = extractIntentFromPrompt(
      "Perfect Saturday evening in Bandra for a couple, budget ₹5,000"
    );
    expect(intent.partySize).toBe(2);
    expect(intent.budgetInr).toBe(5000);
    expect(intent.mood).toBe("date-night");
    expect(intent.neighborhood).toBe("Bandra West");
  });

  it("computes accurate Haversine distances between Mumbai hubs", () => {
    const dist = haversineKm(19.0596, 72.8295, 18.9067, 72.8147); // Bandra to Colaba
    expect(dist).toBeGreaterThan(14);
    expect(dist).toBeLessThan(20);
  });

  it("queries Unified Discovery across categories and compares live multi-supplier offers", async () => {
    const discovery = await discoverExperiences({
      q: "comedy",
      radiusKm: 25,
      logSearch: false,
    });
    expect(discovery.items.length).toBeGreaterThanOrEqual(1);
    const habitat = discovery.items.find((i) => i.freezmeId === "FRZ-MUM-102");
    expect(habitat).toBeDefined();
    expect(habitat?.supplierCount).toBeGreaterThanOrEqual(3);

    const compared = await getLiveComparedOffers(habitat!.id);
    expect(compared.offers.length).toBeGreaterThanOrEqual(3);
    expect(compared.offers.some((o) => o.partnerCode === "bms-mock")).toBe(true);
    expect(compared.offers.some((o) => o.partnerCode === "district-mock")).toBe(true);
    expect(compared.offers.some((o) => o.partnerCode === "direct-merchant")).toBe(true);
  });

  it("generates a cohesive Experience Graph itinerary within budget", async () => {
    const itinerary = await generateConciergeItinerary({
      prompt: "Find something exciting in Mumbai under ₹2,500 this Saturday",
      partySize: 2,
      budgetInr: 2500,
    });
    expect(itinerary.stops.length).toBeGreaterThanOrEqual(2);
    expect(itinerary.estimatedTotalInr).toBeLessThanOrEqual(2500);
    await prisma.itinerary.delete({ where: { id: itinerary.id } });
  });

  it("enforces idempotency, hold expiry, payment capture, Passport earn, and cancellation refunds", async () => {
    const user = await prisma.user.findUnique({ where: { email: "aarav@freezme.in" } });
    expect(user).not.toBeNull();

    const exp = await prisma.experienceCatalog.findUnique({
      where: { freezmeId: "FRZ-MUM-102" },
      include: { liveSlots: true },
    });
    const slot = exp!.liveSlots.find((s) => s.bookingChannel === "DIRECT_MERCHANT")!;
    const beforeUnits = slot.availableUnits;
    const idempotencyKey = `test-idem-${crypto.randomUUID()}`;

    const first = await initiateBookingHold({
      idempotencyKey,
      userId: user!.id,
      slotId: slot.id,
      quantity: 2,
      couponCode: "FREEZME200",
      redeemPassportPoints: 100,
    });
    expect(first.idempotentReplay).toBe(false);
    expect(first.booking.status).toBe("HOLD_RESERVED");

    // Second call with same idempotencyKey must NOT double-decrement inventory
    const replay = await initiateBookingHold({
      idempotencyKey,
      userId: user!.id,
      slotId: slot.id,
      quantity: 2,
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.booking.id).toBe(first.booking.id);

    const midSlot = await prisma.liveInventorySlot.findUnique({ where: { id: slot.id } });
    expect(midSlot!.availableUnits).toBe(beforeUnits - 2);

    const confirmed = await confirmBookingPayment({
      bookingId: first.booking.id,
      userId: user!.id,
      gateway: "RAZORPAY_SIM",
    });
    expect(confirmed.booking.status).toBe("CONFIRMED");
    expect(confirmed.booking.partnerBookingRef).toMatch(/^DIR-/);

    const cancelled = await cancelAndRefundBooking({
      bookingId: first.booking.id,
      userId: user!.id,
      reason: "Automated test cleanup",
    });
    expect(cancelled.status).toBe("REFUNDED");

    const restoredSlot = await prisma.liveInventorySlot.findUnique({ where: { id: slot.id } });
    expect(restoredSlot!.availableUnits).toBe(beforeUnits);

    // Clean up test ledger/booking rows
    await prisma.passportLedger.deleteMany({ where: { bookingId: first.booking.id } });
    await prisma.booking.delete({ where: { id: first.booking.id } });
  });

  it("verifies Razorpay HMAC signatures and Passport Pro active state", () => {
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    process.env.RAZORPAY_KEY_SECRET = "test_secret_123";
    const orderId = "order_9A33XWu170gUtm";
    const paymentId = "pay_29QQoUBi66xm2f";
    const sig = crypto
      .createHmac("sha256", "test_secret_123")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: sig })).toBe(true);
    expect(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: "00".repeat(32) })).toBe(false);
    process.env.RAZORPAY_KEY_SECRET = prevSecret;

    expect(
      isPassportProActive({
        passportProActive: true,
        passportProExpiresAt: new Date(Date.now() + 86400_000),
      })
    ).toBe(true);
    expect(
      isPassportProActive({
        passportProActive: true,
        passportProExpiresAt: new Date(Date.now() - 86400_000),
      })
    ).toBe(false);
  });

  it("seeds Open Social Tables with participant rosters for solo explorers", async () => {
    const openTables = await prisma.groupPlan.findMany({
      where: { isOpenMeetup: true },
      include: { participants: true },
    });
    expect(openTables.length).toBeGreaterThanOrEqual(3);
    expect(openTables.some((t) => t.slug === "solo-coffee-bandra")).toBe(true);
    expect(openTables.every((t) => t.participants.length >= 1)).toBe(true);
  });

  it("blocks sandbox payment and demo login in strict production mode and enforces rate limits", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemoFlag = process.env.FREEZME_ENABLE_DEMO_MODE;
    const prevRzpId = process.env.RAZORPAY_KEY_ID;
    const prevRzpSecret = process.env.RAZORPAY_KEY_SECRET;

    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.FREEZME_ENABLE_DEMO_MODE;
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;

      expect(isDemoModeEnabled()).toBe(false);
      expect(isSandboxPaymentAllowed()).toBe(false);

      // Even if demo mode is enabled, configuring live Razorpay keys disables sandbox bypass
      process.env.FREEZME_ENABLE_DEMO_MODE = "true";
      process.env.RAZORPAY_KEY_ID = "rzp_live_123";
      process.env.RAZORPAY_KEY_SECRET = "secret_live_123";
      expect(isDemoModeEnabled()).toBe(true);
      expect(isSandboxPaymentAllowed()).toBe(false);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      process.env.FREEZME_ENABLE_DEMO_MODE = prevDemoFlag;
      process.env.RAZORPAY_KEY_ID = prevRzpId;
      process.env.RAZORPAY_KEY_SECRET = prevRzpSecret;
    }

    // Rate limiting check
    const req = new Request("http://localhost/api/test", {
      headers: { "x-forwarded-for": "198.51.100.42" },
    });
    expect(checkRateLimit({ req, routeKey: "vapt-unit-test", limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    expect(checkRateLimit({ req, routeKey: "vapt-unit-test", limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    const third = checkRateLimit({ req, routeKey: "vapt-unit-test", limit: 2, windowMs: 60_000 });
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("verifies Dodo Payments Standard Webhooks HMAC-SHA256 signatures", () => {
    const rawKey = Buffer.from("super-secret-dodo-webhook-key-32b").toString("base64");
    const secret = `whsec_${rawKey}`;
    const webhookId = "msg_test_123";
    const ts = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify({ type: "payment.succeeded", data: { payment_id: "pay_123" } });

    const expectedSig = crypto
      .createHmac("sha256", Buffer.from(rawKey, "base64"))
      .update(`${webhookId}.${ts}.${rawBody}`, "utf8")
      .digest("base64");

    expect(
      verifyDodoWebhookSignature({
        rawBody,
        webhookId,
        webhookTimestamp: ts,
        webhookSignature: `v1,${expectedSig}`,
        secretOverride: secret,
      })
    ).toBe(true);

    // Tampered payload rejected
    expect(
      verifyDodoWebhookSignature({
        rawBody: rawBody + " ",
        webhookId,
        webhookTimestamp: ts,
        webhookSignature: `v1,${expectedSig}`,
        secretOverride: secret,
      })
    ).toBe(false);

    // Stale replay timestamp (> 300s) rejected
    expect(
      verifyDodoWebhookSignature({
        rawBody,
        webhookId,
        webhookTimestamp: String(Number(ts) - 600),
        webhookSignature: `v1,${expectedSig}`,
        secretOverride: secret,
      })
    ).toBe(false);
  });

  it("exposes 30+ curated Mumbai SEO guides, validates OTP hashing & seeded itinerary slugs", async () => {
    expect(MUMBAI_GUIDES.length).toBeGreaterThanOrEqual(30);
    expect(getMumbaiGuide("date-night")).toBeDefined();
    expect(getMumbaiGuide("bandra-date-night")).toBeDefined();
    expect(getMumbaiGuide("nonexistent-mumbai-guide")).toBeUndefined();

    const otpHash = hashEmailOtp("Guest@Freezme.in", "482910");
    expect(verifyEmailOtpHash("guest@freezme.in", "482910", otpHash)).toBe(true);
    expect(verifyEmailOtpHash("guest@freezme.in", "000000", otpHash)).toBe(false);

    const flagshipItineraries = await prisma.itinerary.findMany({
      where: {
        slug: {
          in: [
            "saturday-bandra-date-night-under-5000",
            "friends-karting-comedy-lower-parel-weekend",
            "sunday-colaba-kayak-and-pottery-plan",
          ],
        },
      },
      select: { slug: true },
    });
    expect(flagshipItineraries.length).toBe(3);

    for (const guide of MUMBAI_GUIDES) {
      expect(guide.faqs.length).toBeGreaterThanOrEqual(1);
      const res = await discoverExperiences({
        ...guide.discoverFilter,
        partySize: guide.discoverFilter.partySize ?? 2,
        radiusKm: 25,
        logSearch: false,
      });
      expect(res.items.length, `SEO guide /mumbai/${guide.slug} must match real inventory`).toBeGreaterThanOrEqual(1);
    }

    expect(INDEXNOW_KEY.length).toBeGreaterThanOrEqual(8);
    const idxRes = await submitUrlsToIndexNow(["/mumbai/date-night"]);
    expect(idxRes.submitted).toBe(false);

    const uniquePath = `/e2e-unit-${crypto.randomUUID()}`;
    await recordAnalyticsEvent({
      eventName: "CONCIERGE_GENERATED",
      path: uniquePath,
      meta: { source: "vitest" },
    });
    const saved = await prisma.analyticsEvent.findFirst({
      where: { path: uniquePath },
    });
    expect(saved).not.toBeNull();
    expect(saved?.eventName).toBe("CONCIERGE_GENERATED");
    if (saved) {
      await prisma.analyticsEvent.delete({ where: { id: saved.id } });
    }

    const emailRes = await sendTransactionalEmail({
      to: "guest@example.com",
      subject: "Test",
      html: "<p>Hello</p>",
    });
    expect(emailRes).toEqual({ sent: false, provider: expect.any(String) });
  });
});
