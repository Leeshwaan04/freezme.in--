import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { UserRole } from "@prisma/client";
import { hashPassword, isAdminEmail, resolveEffectiveRole, verifyPassword } from "@/lib/auth";
import { hashEmailOtp, verifyEmailOtpHash } from "@/lib/auth-otp";
import { extractIntentFromPrompt, generateConciergeItinerary } from "@/lib/ai/concierge";
import { haversineKm, discoverExperiences } from "@/lib/search/discovery";
import { getLiveComparedOffers } from "@/lib/partners/registry";
import { verifiedPartnerWhere } from "@/lib/partners/verified";
import { prisma } from "@/lib/db";
import {
  confirmBookingPayment,
  initiateBookingHold,
  isPassportProActive,
} from "@/lib/bookings/orchestrator";
import { releaseExpiredHolds, releaseHoldForUser } from "@/lib/bookings/holds";
import { evaluateCoupon } from "@/lib/bookings/coupons";
import { toCustomerBooking } from "@/lib/bookings/serialize";
import { getPassportBalance } from "@/lib/auth";
import { activatePassportPro } from "@/lib/payments/passport-pro";
import { assertShowsTruePrice, clearDodoProductCache, verifyDodoWebhookSignature, type DodoProduct } from "@/lib/payments/dodo";
import {
  CheckoutUnavailableError,
  bookingLineItemName,
  startDodoBookingCheckout,
  startDodoBookingsCheckout,
} from "@/lib/payments/dodo-booking";
import { holdPlanStops, PlanHoldError } from "@/lib/bookings/plan";
import { archiveAbandonedDodoProducts } from "@/lib/bookings/holds";
import { getPaymentGatewayMode, isE2ETestMode } from "@/lib/security/mode";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getMumbaiGuide, MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";
import { INDEXNOW_KEY, submitUrlsToIndexNow } from "@/lib/seo/indexnow";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";

// Deterministic stand-ins for the external payment gateway / email provider. Never set outside tests.
process.env.FREEZME_E2E_TEST_MODE = "true";

const runId = crypto.randomUUID().slice(0, 8);
const consumerEmail = `unit-consumer-${runId}@example.test`;
const partnerEmail = `unit-partner-${runId}@example.test`;

let consumerId = "";
let partnerUserId = "";
let experienceId = "";
let directPartnerId = "";
const createdSlotIds: string[] = [];

async function makeSlot(overrides: { units?: number; startsInMs?: number; priceInr?: number } = {}) {
  const startsAt = new Date(Date.now() + (overrides.startsInMs ?? 6 * 60 * 60 * 1000));
  const price = overrides.priceInr ?? 1200;
  const slot = await prisma.liveInventorySlot.create({
    data: {
      experienceId,
      partnerId: directPartnerId,
      supplierDisplayName: "Unit Test Venue",
      supplierProductRef: `UNIT-${crypto.randomUUID().slice(0, 6)}`,
      slotLabel: "Unit test slot",
      startsAt,
      endsAt: new Date(startsAt.getTime() + 90 * 60 * 1000),
      basePriceInr: price,
      convenienceFeeInr: 50,
      offerLabel: null,
      discountInr: 0,
      finalPriceInr: price + 50,
      availableUnits: overrides.units ?? 10,
      bookingChannel: "DIRECT_MERCHANT",
      expiresAt: startsAt,
    },
  });
  createdSlotIds.push(slot.id);
  return slot;
}

async function unitsLeft(slotId: string) {
  return (await prisma.liveInventorySlot.findUniqueOrThrow({ where: { id: slotId } })).availableUnits;
}

beforeAll(async () => {
  const exp = await prisma.experienceCatalog.findUnique({ where: { freezmeId: "FRZ-MUM-102" } });
  expect(exp, "run `npm run db:seed` against the local dev database first").not.toBeNull();
  experienceId = exp!.id;
  // A venue of our own for this run, so results never depend on which logins the
  // e2e suite (or a real venue) has attached to the shared "direct-merchant" partner.
  const partner = await prisma.partnerIntegration.create({
    data: {
      code: `unit-venue-${runId}`,
      name: `Unit Venue ${runId}`,
      adapterType: "DIRECT_MERCHANT",
      supplyStage: "STAGE_1_DIRECT",
      status: "ACTIVE",
      commissionBps: 1200,
    },
  });
  directPartnerId = partner.id;

  const consumer = await prisma.user.create({
    data: {
      email: consumerEmail,
      name: "Unit Consumer",
      passwordHash: hashPassword(crypto.randomUUID()),
      role: UserRole.CONSUMER,
      passportEntries: {
        create: { pointsDelta: 600, type: "BONUS", category: "ONBOARDING", description: "unit test balance" },
      },
    },
  });
  consumerId = consumer.id;
});

afterAll(async () => {
  await prisma.passportLedger.deleteMany({ where: { userId: { in: [consumerId, partnerUserId].filter(Boolean) } } });
  await prisma.booking.deleteMany({ where: { userId: consumerId } });
  await prisma.liveInventorySlot.deleteMany({ where: { id: { in: createdSlotIds } } });
  await prisma.user.deleteMany({ where: { email: { in: [consumerEmail, partnerEmail] } } });
  await prisma.partnerIntegration.deleteMany({ where: { id: directPartnerId } });
});

describe("Freezme core: pure logic", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("mumbai2026");
    expect(verifyPassword("mumbai2026", hash)).toBe(true);
    expect(verifyPassword("wrongpass", hash)).toBe(false);
  });

  it("extracts intent, budget, party size, and neighborhood from natural language", () => {
    const intent = extractIntentFromPrompt("Perfect Saturday evening in Bandra for a couple, budget ₹5,000");
    expect(intent.partySize).toBe(2);
    expect(intent.budgetInr).toBe(5000);
    expect(intent.mood).toBe("date-night");
    expect(intent.neighborhood).toBe("Bandra West");
  });

  it("reads party size and budget from how people actually type them", () => {
    const cases: Array<[string, number, number]> = [
      ["Plan a birthday celebration for 6 friends in Bandra under ₹8,000", 6, 8000],
      ["Find something exciting in Mumbai under ₹2,000 this Saturday", 2, 2000],
      ["date night for 6 friends, 12k budget", 6, 12000], // a head count beats the word "date"
      ["dinner for 6 at 7:30, ₹2.5k", 6, 2500], // "7:30" is a time, not a party
      ["drinks for 4 pm with the gang", 4, 5000], // "4 pm" is a time; "gang" means a group
      ["something fun for 2 hours", 2, 5000],
      ["family of 5, kids under 10, budget ₹4,000", 5, 4000], // "under 10" is an age, not a budget
      ["six of us, 3000 rupees", 6, 3000],
      ["budget ₹99,99,99,999", 2, 100000], // capped at the API maximum
      ["asdf qwerty", 2, 5000],
    ];
    for (const [prompt, party, budget] of cases) {
      const intent = extractIntentFromPrompt(prompt);
      expect([intent.partySize, intent.budgetInr], prompt).toEqual([party, budget]);
    }
    // Values the person set on the form win over the text
    const pinned = extractIntentFromPrompt("Plan for 6 friends under ₹8,000", { partySize: 3, budgetInr: 4000 });
    expect([pinned.partySize, pinned.budgetInr]).toEqual([3, 4000]);
  });

  it("computes accurate Haversine distances between Mumbai hubs", () => {
    const dist = haversineKm(19.0596, 72.8295, 18.9067, 72.8147);
    expect(dist).toBeGreaterThan(14);
    expect(dist).toBeLessThan(20);
  });

  it("admin power comes only from FREEZME_ADMIN_EMAILS, never from the stored role", () => {
    const prev = process.env.FREEZME_ADMIN_EMAILS;
    process.env.FREEZME_ADMIN_EMAILS = "Boss@Freezme.in, ops@freezme.in";
    try {
      expect(isAdminEmail("boss@freezme.in")).toBe(true);
      expect(resolveEffectiveRole("boss@freezme.in", "CONSUMER")).toBe("ADMIN");
      expect(resolveEffectiveRole("someone@else.com", "ADMIN")).toBe("CONSUMER");
      expect(resolveEffectiveRole("venue@cafe.in", "PARTNER")).toBe("PARTNER");
    } finally {
      if (prev === undefined) delete process.env.FREEZME_ADMIN_EMAILS;
      else process.env.FREEZME_ADMIN_EMAILS = prev;
    }
  });

  it("test-only payment/email stand-ins are impossible on any Vercel deployment or remote database", () => {
    const saved = {
      VERCEL: process.env.VERCEL,
      VERCEL_ENV: process.env.VERCEL_ENV,
      DATABASE_URL: process.env.DATABASE_URL,
    };
    const restore = () => {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    };
    try {
      for (const env of ["production", "preview", "development"]) {
        restore();
        process.env.VERCEL_ENV = env;
        expect(isE2ETestMode(), `VERCEL_ENV=${env}`).toBe(false);
        expect(getPaymentGatewayMode()).not.toBe("e2e-test");
      }

      restore();
      process.env.VERCEL = "1";
      expect(isE2ETestMode(), "VERCEL=1").toBe(false);

      restore();
      process.env.DATABASE_URL = "postgresql://u:p@ep-example-pooler.ap-southeast-1.aws.neon.tech/neondb";
      expect(isE2ETestMode(), "remote database").toBe(false);

      restore();
      delete process.env.DATABASE_URL;
      expect(isE2ETestMode(), "no database configured").toBe(false);
    } finally {
      restore();
    }
    // Local machine + local database + the flag: the e2e suite's own setup
    expect(isE2ETestMode()).toBe(true);
  });

  it("verifies Passport Pro expiry state", () => {
    expect(isPassportProActive({ passportProActive: true, passportProExpiresAt: new Date(Date.now() + 86400_000) })).toBe(true);
    expect(isPassportProActive({ passportProActive: true, passportProExpiresAt: new Date(Date.now() - 86400_000) })).toBe(false);
  });

  it("enforces rate limits per client", () => {
    const req = new Request("http://localhost/api/test", { headers: { "x-forwarded-for": "198.51.100.42" } });
    expect(checkRateLimit({ req, routeKey: "unit", limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    expect(checkRateLimit({ req, routeKey: "unit", limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    const third = checkRateLimit({ req, routeKey: "unit", limit: 2, windowMs: 60_000 });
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
    const base = { webhookId, webhookTimestamp: ts, webhookSignature: `v1,${expectedSig}`, secretOverride: secret };
    expect(verifyDodoWebhookSignature({ rawBody, ...base })).toBe(true);
    expect(verifyDodoWebhookSignature({ rawBody: rawBody + " ", ...base })).toBe(false);
    expect(verifyDodoWebhookSignature({ rawBody, ...base, webhookTimestamp: String(Number(ts) - 600) })).toBe(false);
  });

  it("hashes email OTPs case-insensitively and rejects wrong codes", () => {
    const otpHash = hashEmailOtp("Guest@Freezme.in", "482910");
    expect(verifyEmailOtpHash("guest@freezme.in", "482910", otpHash)).toBe(true);
    expect(verifyEmailOtpHash("guest@freezme.in", "000000", otpHash)).toBe(false);
  });

  it("strips Freezme commission and venue payout from customer-facing bookings", () => {
    const safe = toCustomerBooking({
      commissionInr: 180,
      netPartnerPayoutInr: 1020,
      partner: { id: "p1", code: "direct-merchant", name: "Venue", commissionBps: 1400, config: { secret: true } },
    });
    expect(safe.commissionInr).toBe(0);
    expect(safe.netPartnerPayoutInr).toBe(0);
    expect(Object.keys(safe.partner).sort()).toEqual(["code", "id", "name"]);
  });
});

describe("Freezme core: verified-only inventory", () => {
  it("shows no bookable offers until a venue partner login exists, then only that venue's slots", async () => {
    const slot = await makeSlot();

    const before = await getLiveComparedOffers(experienceId);
    expect(before.offers.some((o) => o.slotId === slot.id)).toBe(false);

    await expect(
      initiateBookingHold({ idempotencyKey: `unverified-${runId}`, userId: consumerId, slotId: slot.id, quantity: 1 })
    ).rejects.toThrow(/isn't open for online booking/i);

    const partnerUser = await prisma.user.create({
      data: {
        email: partnerEmail,
        name: "Unit Partner",
        passwordHash: hashPassword(crypto.randomUUID()),
        role: UserRole.PARTNER,
        partnerId: directPartnerId,
      },
    });
    partnerUserId = partnerUser.id;

    const { freezmeCache } = await import("@/lib/cache");
    await freezmeCache.del(`live-offers:${experienceId}`);
    const after = await getLiveComparedOffers(experienceId);
    expect(after.offers.find((o) => o.slotId === slot.id)?.partnerCode).toBe(`unit-venue-${runId}`);
    // Other verified venues may also sell this listing (the e2e suite adds one); unverified ones never appear
    const verifiedCodes = new Set(
      (await prisma.partnerIntegration.findMany({ where: verifiedPartnerWhere, select: { code: true } })).map((p) => p.code)
    );
    expect(after.offers.every((o) => verifiedCodes.has(o.partnerCode))).toBe(true);

    const discovery = await discoverExperiences({ q: "comedy", radiusKm: 25, logSearch: false });
    const habitat = discovery.items.find((i) => i.id === experienceId);
    expect(habitat?.hasLiveInventory).toBe(true);
    expect(habitat?.supplierCount).toBe(new Set(after.offers.map((o) => o.partnerCode)).size);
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
});

describe("Freezme core: booking lifecycle", () => {
  it("is idempotent, decrements stock once, applies a coupon once per account, and confirms exactly once", async () => {
    const slot = await makeSlot({ units: 10 });
    const key = `idem-${crypto.randomUUID()}`;

    const first = await initiateBookingHold({
      idempotencyKey: key,
      userId: consumerId,
      slotId: slot.id,
      quantity: 2,
      couponCode: "FREEZME200",
      redeemPassportPoints: 100,
    });
    expect(first.idempotentReplay).toBe(false);
    expect(first.booking.status).toBe("HOLD_RESERVED");
    expect(first.booking.couponCode).toBe("FREEZME200");
    // 2 × 1200 + 2 × 50 fee − 200 coupon − 100 points
    expect(first.booking.totalPaidInr).toBe(2400 + 100 - 200 - 100);
    expect(await unitsLeft(slot.id)).toBe(8);

    // Replay with the same key never double-books
    const replay = await initiateBookingHold({ idempotencyKey: key, userId: consumerId, slotId: slot.id, quantity: 2 });
    expect(replay.idempotentReplay).toBe(true);
    expect(await unitsLeft(slot.id)).toBe(8);

    // Points are escrowed while the hold is live
    expect(await getPassportBalance(consumerId)).toBe(500);

    // The same coupon cannot fund a second booking for this account
    await expect(
      initiateBookingHold({ idempotencyKey: `idem-2-${key}`, userId: consumerId, slotId: slot.id, quantity: 1, couponCode: "FREEZME200" })
    ).rejects.toThrow(/already used/i);
    expect((await evaluateCoupon({ code: "NOPE-NOT-REAL", subtotalInr: 5000, userId: consumerId })).ok).toBe(false);
    expect((await evaluateCoupon({ code: "FREEZME200", subtotalInr: 100 })).error).toMatch(/minimum spend/i);

    // Webhook and return-page confirming at the same moment: exactly one winner, one reward
    const [a, b] = await Promise.all([
      confirmBookingPayment({ bookingId: first.booking.id, userId: consumerId, gateway: "E2E_TEST" }),
      confirmBookingPayment({ bookingId: first.booking.id, userId: consumerId, gateway: "E2E_TEST" }),
    ]);
    expect(a.booking.status).toBe("CONFIRMED");
    expect(b.booking.status).toBe("CONFIRMED");
    expect([a.alreadyConfirmed, b.alreadyConfirmed].filter(Boolean).length).toBe(1);

    const earns = await prisma.passportLedger.count({ where: { bookingId: first.booking.id, type: "EARN" } });
    const redeems = await prisma.passportLedger.count({ where: { bookingId: first.booking.id, type: "REDEEM" } });
    expect(earns).toBe(1);
    expect(redeems).toBe(1);
    expect(await unitsLeft(slot.id)).toBe(8);
  });

  it("releases unpaid holds: seats and escrowed points return, and paid bookings can't be released", async () => {
    const slot = await makeSlot({ units: 6 });
    const balanceBefore = await getPassportBalance(consumerId);

    const held = await initiateBookingHold({
      idempotencyKey: `rel-${crypto.randomUUID()}`,
      userId: consumerId,
      slotId: slot.id,
      quantity: 3,
      redeemPassportPoints: 90,
    });
    expect(await unitsLeft(slot.id)).toBe(3);
    expect(await getPassportBalance(consumerId)).toBe(balanceBefore - 90);

    expect(await releaseHoldForUser(held.booking.id, consumerId)).toBe(true);
    expect(await releaseHoldForUser(held.booking.id, consumerId)).toBe(false);
    expect(await unitsLeft(slot.id)).toBe(6);
    expect(await getPassportBalance(consumerId)).toBe(balanceBefore);

    const paid = await initiateBookingHold({ idempotencyKey: `rel-paid-${crypto.randomUUID()}`, userId: consumerId, slotId: slot.id, quantity: 1 });
    await confirmBookingPayment({ bookingId: paid.booking.id, userId: consumerId, gateway: "E2E_TEST" });
    expect(await releaseHoldForUser(paid.booking.id, consumerId)).toBe(false);
  });

  it("sweeps expired holds back into stock", async () => {
    const slot = await makeSlot({ units: 5 });
    const held = await initiateBookingHold({ idempotencyKey: `exp-${crypto.randomUUID()}`, userId: consumerId, slotId: slot.id, quantity: 4 });
    expect(await unitsLeft(slot.id)).toBe(1);

    await prisma.booking.update({ where: { id: held.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } });
    expect(await releaseExpiredHolds()).toBeGreaterThanOrEqual(1);
    expect(await unitsLeft(slot.id)).toBe(5);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.booking.id } })).status).toBe("EXPIRED");
  });

  it("honours a payment that lands after the hold expired if seats are still free, and flags it if they are gone", async () => {
    const slot = await makeSlot({ units: 4 });
    const held = await initiateBookingHold({ idempotencyKey: `late-${crypto.randomUUID()}`, userId: consumerId, slotId: slot.id, quantity: 2 });
    await prisma.booking.update({ where: { id: held.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } });
    await releaseExpiredHolds();
    expect(await unitsLeft(slot.id)).toBe(4);

    // Seats still free -> paid customer keeps their booking
    const ok = await confirmBookingPayment({ bookingId: held.booking.id, userId: consumerId, gateway: "E2E_TEST" });
    expect(ok.booking.status).toBe("CONFIRMED");
    expect(await unitsLeft(slot.id)).toBe(2);

    // Seats gone -> clear error, nothing silently confirmed
    const slot2 = await makeSlot({ units: 2 });
    const held2 = await initiateBookingHold({ idempotencyKey: `late2-${crypto.randomUUID()}`, userId: consumerId, slotId: slot2.id, quantity: 2 });
    await prisma.booking.update({ where: { id: held2.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } });
    await releaseExpiredHolds();
    await prisma.liveInventorySlot.update({ where: { id: slot2.id }, data: { availableUnits: 0 } });
    await expect(
      confirmBookingPayment({ bookingId: held2.booking.id, userId: consumerId, gateway: "E2E_TEST" })
    ).rejects.toThrow(/team has been alerted/i);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held2.booking.id } })).status).not.toBe("CONFIRMED");
  });

  it("rejects a stand-in payment outside test mode", async () => {
    const slot = await makeSlot({ units: 3 });
    const held = await initiateBookingHold({ idempotencyKey: `nomode-${crypto.randomUUID()}`, userId: consumerId, slotId: slot.id, quantity: 1 });
    const prev = process.env.FREEZME_E2E_TEST_MODE;
    process.env.FREEZME_E2E_TEST_MODE = "false";
    try {
      await expect(
        confirmBookingPayment({ bookingId: held.booking.id, userId: consumerId, gateway: "E2E_TEST" })
      ).rejects.toThrow();
    } finally {
      process.env.FREEZME_E2E_TEST_MODE = prev;
    }
  });

  it("applies one Passport Pro payment only once", async () => {
    const ref = `pay_unit_${crypto.randomUUID().slice(0, 8)}`;
    const first = await activatePassportPro(consumerId, ref);
    expect(first.alreadyPro).toBe(false);
    const firstExpiry = first.passportProExpiresAt;
    await new Promise((r) => setTimeout(r, 15));
    const replay = await activatePassportPro(consumerId, ref);
    expect(replay.passportProExpiresAt).toBe(firstExpiry);
    await prisma.user.update({ where: { id: consumerId }, data: { passportProActive: false, passportProExpiresAt: null } });
  });
});

describe("Freezme core: content & plumbing", () => {
  it("exposes 25+ curated Mumbai SEO guides that only list bookable catalog items", async () => {
    expect(MUMBAI_GUIDES.length).toBeGreaterThanOrEqual(25);
    expect(getMumbaiGuide("fun-with-friends")).toBeDefined();
    // Freezme is for group outings: no date-night or couples guides
    expect(getMumbaiGuide("date-night")).toBeUndefined();
    expect(getMumbaiGuide("nonexistent-mumbai-guide")).toBeUndefined();

    for (const guide of MUMBAI_GUIDES) {
      expect(guide.faqs.length).toBeGreaterThanOrEqual(1);
      const text = JSON.stringify(guide);
      expect(text, `/mumbai/${guide.slug} must not claim third-party comparisons`).not.toMatch(/BookMyShow|District by|District app|District feed|(,|or|and) District\b/i);
      expect(text, `/mumbai/${guide.slug} must not promise refunds`).not.toMatch(/free cancellation|refund window/i);
      expect(text, `/mumbai/${guide.slug} must not read as dating`).not.toMatch(/date night|\bdate (ideas|plans?|dining)\b|couples?\b|romantic/i);
      const res = await discoverExperiences({
        ...guide.discoverFilter,
        partySize: guide.discoverFilter.partySize ?? 2,
        radiusKm: 25,
        logSearch: false,
      });
      // Guides only ever list what a visitor can book (a venue slot or a real listing elsewhere)
      for (const item of res.items) {
        expect(item.hasLiveInventory || item.externalListings.length > 0, `/mumbai/${guide.slug}: ${item.slug}`).toBe(true);
      }
    }
  });

  it("ships the flagship itineraries, analytics, IndexNow and email fallbacks", async () => {
    const flagship = await prisma.itinerary.findMany({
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
    expect(flagship.length).toBe(3);

    expect(INDEXNOW_KEY.length).toBeGreaterThanOrEqual(8);
    expect((await submitUrlsToIndexNow(["/mumbai/fun-with-friends"])).submitted).toBe(false);

    const uniquePath = `/unit-${crypto.randomUUID()}`;
    await recordAnalyticsEvent({ eventName: "CONCIERGE_GENERATED", path: uniquePath, meta: { source: "vitest" } });
    const saved = await prisma.analyticsEvent.findFirst({ where: { path: uniquePath } });
    expect(saved?.eventName).toBe("CONCIERGE_GENERATED");
    if (saved) await prisma.analyticsEvent.delete({ where: { id: saved.id } });

    const emailRes = await sendTransactionalEmail({ to: "guest@example.com", subject: "Test", html: "<p>Hello</p>" });
    expect(emailRes).toEqual({ sent: false, provider: expect.any(String) });
  });
});

describe("Freezme core: Dodo checkout charges exactly the shown price", () => {
  type Call = { method: string; path: string; body: Record<string, unknown> | null };
  let calls: Call[] = [];
  const templateTaxInclusive: boolean | null = false; // irrelevant to bookings: only its tax category and brand are copied
  let storeTaxInclusive = true; // what Dodo "stores" for products we create
  let payment: Record<string, unknown> = {};
  let productSeq = 0;
  const savedEnv: Record<string, string | undefined> = {};
  const DODO_ENV = {
    DODO_PAYMENTS_API_KEY: "dodo_test_unit",
    DODO_PAYMENTS_ENV: "test",
    DODO_PRODUCT_BOOKING_UNIT: "tmpl_unit",
    DODO_PRODUCT_PASSPORT_PRO: "pro_unit",
  };

  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

  const fakeDodo = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ method, path: url.pathname, body });
    if (method === "GET" && url.pathname === "/products/tmpl_unit") {
      return json(200, {
        product_id: "tmpl_unit",
        name: "Booking unit",
        tax_category: "digital_products",
        brand_id: "brand_unit",
        price: { type: "one_time_price", price: 100, currency: "INR", tax_inclusive: templateTaxInclusive },
      });
    }
    if (method === "POST" && url.pathname === "/products") {
      productSeq += 1;
      const price = body!.price as Record<string, unknown>;
      return json(200, { ...body, product_id: `prod_unit_${productSeq}`, price: { ...price, tax_inclusive: storeTaxInclusive } });
    }
    if (method === "POST" && url.pathname === "/checkouts") {
      return json(200, { session_id: `cks_unit_${calls.length}`, checkout_url: "https://test.checkout.dodopayments.com/x" });
    }
    if (method === "GET" && url.pathname.startsWith("/payments/")) return json(200, payment);
    if (method === "DELETE" && url.pathname.startsWith("/products/")) return json(200, {});
    return json(404, { error: "unexpected call in test" });
  });

  beforeAll(() => {
    for (const [k, v] of Object.entries(DODO_ENV)) {
      savedEnv[k] = process.env[k];
      process.env[k] = v;
    }
    vi.stubGlobal("fetch", fakeDodo);
    clearDodoProductCache();
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    clearDodoProductCache();
  });

  async function heldBooking(quantity = 2) {
    const slot = await makeSlot({ units: 5, priceInr: 450 });
    const { booking } = await initiateBookingHold({
      idempotencyKey: `dodo-${crypto.randomUUID()}`,
      userId: consumerId,
      slotId: slot.id,
      quantity,
    });
    return booking;
  }
  const start = (bookingId: string) =>
    startDodoBookingCheckout({
      bookingId,
      userId: consumerId,
      customerName: "Unit Consumer",
      customerEmail: consumerEmail,
      returnUrl: "http://localhost/bookings",
    });

  it("names the line item after the booking and keeps it within Dodo's 100 characters", () => {
    expect(bookingLineItemName({ title: "The Habitat Saturday Comedy Showcase", slotLabel: "Sat • 8:00 PM", quantity: 2 })).toBe(
      "The Habitat Saturday Comedy Showcase · Sat • 8:00 PM · 2 seats"
    );
    const long = bookingLineItemName({ title: "A".repeat(140), slotLabel: "Sun • 6:30 PM Golden Hour", quantity: 1 });
    expect(long.length).toBeLessThanOrEqual(100);
    expect(long.endsWith(" · Sun • 6:30 PM Golden Hour · 1 seat")).toBe(true);
  });

  it("only accepts INR, tax-inclusive, fixed prices at the exact amount", () => {
    const product = (price: Record<string, unknown>) =>
      ({ product_id: "p", tax_category: "digital_products", price: { type: "one_time_price", ...price } }) as DodoProduct;
    expect(() => assertShowsTruePrice(product({ price: 29900, currency: "INR", tax_inclusive: true }), 29900)).not.toThrow();
    expect(() => assertShowsTruePrice(product({ price: 29900, currency: "INR", tax_inclusive: false }), 29900)).toThrow(/GST would be added/);
    expect(() => assertShowsTruePrice(product({ price: 29900, currency: "INR", tax_inclusive: null }), 29900)).toThrow(/tax_inclusive/);
    expect(() => assertShowsTruePrice(product({ price: 29900, currency: "USD", tax_inclusive: true }), 29900)).toThrow(/currency/);
    expect(() => assertShowsTruePrice(product({ price: 100, currency: "INR", tax_inclusive: true, pay_what_you_want: true }))).toThrow(/pay_what_you_want/);
    expect(() => assertShowsTruePrice(product({ price: 30000, currency: "INR", tax_inclusive: true }), 29900)).toThrow(/expected 29900/);
  });

  it("creates one tax-inclusive INR product per booking, charges it once, and reuses it on retry", async () => {
    calls = [];
    const booking = await heldBooking(2);
    const session = await start(booking.id);
    expect(session.checkoutUrl).toContain("dodopayments.com");

    const created = calls.filter((c) => c.method === "POST" && c.path === "/products");
    expect(created).toHaveLength(1);
    const productBody = created[0].body!;
    expect(productBody.price).toMatchObject({
      type: "one_time_price",
      price: booking.totalPaidInr * 100,
      currency: "INR",
      tax_inclusive: true,
      pay_what_you_want: false,
    });
    expect(productBody.tax_category).toBe("digital_products"); // copied from the template, not chosen in code
    expect(productBody.brand_id).toBe("brand_unit");
    expect(String(productBody.name)).toMatch(/· 2 seats$/);
    expect(String(productBody.description)).toContain(booking.freezmeBookingCode);

    const checkout = calls.find((c) => c.path === "/checkouts")!.body!;
    expect(checkout.product_cart).toEqual([{ product_id: "prod_unit_" + productSeq, quantity: 1 }]); // one line, not "× 998"
    expect(checkout.billing_currency).toBe("INR");
    expect(checkout.metadata).toMatchObject({ type: "BOOKING", bookingId: booking.id });

    // Opening checkout again for the same booking reuses its product
    calls = [];
    await start(booking.id);
    expect(calls.filter((c) => c.method === "POST" && c.path === "/products")).toHaveLength(0);
    expect(calls.filter((c) => c.path === "/checkouts")).toHaveLength(1);
  });

  it("refuses to open checkout if Dodo would not store the price as tax-inclusive", async () => {
    storeTaxInclusive = false;
    try {
      calls = [];
      const booking = await heldBooking(1);
      await expect(start(booking.id)).rejects.toBeInstanceOf(CheckoutUnavailableError);
      expect(calls.filter((c) => c.path === "/checkouts")).toHaveLength(0);
    } finally {
      storeTaxInclusive = true;
    }
  });

  it("confirms on the exact amount, flags an overcharge, archives the product, and refuses an underpayment", async () => {
    // Exact amount
    const exact = await heldBooking(2);
    await start(exact.id);
    payment = { payment_id: `pay_exact_${runId}`, status: "succeeded", total_amount: exact.totalPaidInr * 100, tax: 15254, currency: "INR", metadata: { bookingId: exact.id } };
    calls = [];
    const ok = await confirmBookingPayment({ bookingId: exact.id, userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) });
    expect(ok.booking.status).toBe("CONFIRMED");
    const exactTx = await prisma.paymentTransaction.findFirstOrThrow({ where: { bookingId: exact.id } });
    expect(exactTx.rawPayload).toMatchObject({ chargedPaise: exact.totalPaidInr * 100, taxPaise: 15254, overchargedPaise: 0 });
    expect((exactTx.rawPayload as Record<string, unknown>).dodoProductId).toMatch(/^prod_unit_/);
    await new Promise((r) => setTimeout(r, 20)); // archiving runs after the response
    expect(calls.some((c) => c.method === "DELETE" && c.path.startsWith("/products/prod_unit_"))).toBe(true);

    // GST added on top: the customer paid, so the booking stands, and the difference is recorded
    const over = await heldBooking(1);
    await start(over.id);
    payment = { payment_id: `pay_over_${runId}`, status: "succeeded", total_amount: over.totalPaidInr * 118, tax: over.totalPaidInr * 18, currency: "INR", metadata: { bookingId: over.id } };
    const overResult = await confirmBookingPayment({ bookingId: over.id, userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) });
    expect(overResult.booking.status).toBe("CONFIRMED");
    const overTx = await prisma.paymentTransaction.findFirstOrThrow({ where: { bookingId: over.id } });
    expect((overTx.rawPayload as Record<string, unknown>).overchargedPaise).toBe(over.totalPaidInr * 18);

    // Less than the shown price is never accepted
    const under = await heldBooking(1);
    await start(under.id);
    payment = { payment_id: `pay_under_${runId}`, status: "succeeded", total_amount: under.totalPaidInr * 100 - 100, tax: 0, currency: "INR", metadata: { bookingId: under.id } };
    await expect(
      confirmBookingPayment({ bookingId: under.id, userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) })
    ).rejects.toThrow(/does not match/);
  });

  it("holds a whole plan all-or-nothing and takes one Dodo payment for every stop", async () => {
    const dinner = await makeSlot({ units: 6, priceInr: 900 });
    const show = await makeSlot({ units: 6, priceInr: 450 });
    const tiny = await makeSlot({ units: 1, priceInr: 300 });

    // One stop can't be held: nothing is held, and the other stop's seats are back
    await expect(
      holdPlanStops({
        userId: consumerId,
        idempotencyKey: `plan-fail-${crypto.randomUUID()}`,
        stops: [
          { slotId: dinner.id, quantity: 2 },
          { slotId: tiny.id, quantity: 2 },
        ],
      })
    ).rejects.toBeInstanceOf(PlanHoldError);
    expect(await unitsLeft(dinner.id)).toBe(6);
    expect(await unitsLeft(tiny.id)).toBe(1);

    const plan = await holdPlanStops({
      userId: consumerId,
      idempotencyKey: `plan-ok-${crypto.randomUUID()}`,
      stops: [
        { slotId: dinner.id, quantity: 2 },
        { slotId: show.id, quantity: 2 },
      ],
    });
    expect(plan.map((b) => b.status)).toEqual(["HOLD_RESERVED", "HOLD_RESERVED"]);
    const ids = plan.map((b) => b.id);
    const totalPaise = plan.reduce((sum, b) => sum + b.totalPaidInr * 100, 0);

    // One checkout, one tax-inclusive line per stop, tagged as a plan
    calls = [];
    await startDodoBookingsCheckout({
      bookingIds: ids,
      userId: consumerId,
      customerName: "Unit Consumer",
      customerEmail: consumerEmail,
      returnUrl: "http://localhost/bookings",
    });
    const checkouts = calls.filter((c) => c.path === "/checkouts");
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0].body!.product_cart).toHaveLength(2);
    expect(checkouts[0].body!.metadata).toMatchObject({ type: "BOOKING_BUNDLE", bookingIds: ids.join(",") });
    const lines = calls.filter((c) => c.method === "POST" && c.path === "/products").map((c) => c.body!.price);
    expect(lines).toEqual(plan.map((b) => expect.objectContaining({ price: b.totalPaidInr * 100, tax_inclusive: true })));

    // A payment for less than the whole plan confirms nothing
    const bundleMeta = { type: "BOOKING_BUNDLE", bookingIds: ids.join(","), userId: consumerId };
    payment = { payment_id: `pay_plan_short_${runId}`, status: "succeeded", total_amount: totalPaise - 100, currency: "INR", metadata: bundleMeta };
    await expect(
      confirmBookingPayment({ bookingId: ids[0], userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) })
    ).rejects.toThrow(/does not match/);

    // The full amount confirms every stop from the same payment
    payment = { ...payment, payment_id: `pay_plan_${runId}`, total_amount: totalPaise };
    for (const id of ids) {
      const done = await confirmBookingPayment({ bookingId: id, userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) });
      expect(done.booking.status).toBe("CONFIRMED");
    }

    // ...but that payment can't be used for a booking outside the plan
    const other = await heldBooking(1);
    await expect(
      confirmBookingPayment({ bookingId: other.id, userId: consumerId, gateway: "DODO_LIVE", dodoPaymentId: String(payment.payment_id) })
    ).rejects.toThrow(/different booking/);
  });

  it("archives products of checkouts abandoned over an hour ago, once", async () => {
    const booking = await heldBooking(1);
    await start(booking.id);
    await releaseHoldForUser(booking.id, consumerId);
    await prisma.booking.update({ where: { id: booking.id }, data: { cancelledAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } });
    const productId = ((await prisma.paymentTransaction.findFirstOrThrow({ where: { bookingId: booking.id } })).rawPayload as Record<string, string>).dodoProductId;

    calls = [];
    expect(await archiveAbandonedDodoProducts()).toBeGreaterThanOrEqual(1);
    expect(calls.some((c) => c.method === "DELETE" && c.path === `/products/${productId}`)).toBe(true);

    calls = [];
    await archiveAbandonedDodoProducts();
    expect(calls.some((c) => c.path === `/products/${productId}`)).toBe(false);
  });
});
