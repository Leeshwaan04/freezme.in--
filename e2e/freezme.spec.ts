import { expect, test, type Browser, type Page } from "@playwright/test";

const RUN = process.env.E2E_RUN_ID ?? Date.now().toString(36);
const CONSUMER_EMAIL = `e2e-consumer-${RUN}@example.test`;
const ADMIN_EMAIL = "e2e-admin@example.test";
const PARTNER_A = "e2e-partner-a@example.test";
const PARTNER_B = "e2e-partner-b@example.test";
const TEST_CODE = "424242";

function attachRuntimeGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on("console", (msg) => {
    // Browsers log every intentional 4xx fetch as a console error; those are asserted explicitly below.
    if (msg.type() === "error" && !/status of 4\d\d/.test(msg.text())) consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 500 || (res.status() === 404 && !res.url().includes("nonexistent"))) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean: () => {
      expect(consoleErrors, "No console errors expected").toEqual([]);
      expect(pageErrors, "No uncaught page errors expected").toEqual([]);
      expect(failedRequests, "No 404/5xx network responses expected").toEqual([]);
    },
  };
}

async function assertNoOverflowAndImagesLoaded(page: Page) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const imgs = Array.from(document.querySelectorAll("img"));
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      brokenImgs: imgs.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute("src")),
    };
  });
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.brokenImgs).toEqual([]);
}

/** Real passwordless sign-in through the UI (the only login path the product has). */
async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: /^Sign in$/i }).first().click();
  await completeSignInDialog(page, email);
}

/** Finishes the sign-in dialog, however it was opened. */
async function completeSignInDialog(page: Page, email: string) {
  const dialog = page.getByRole("dialog", { name: /Sign in with your email/i });
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByRole("button", { name: /Email me a code/i }).click();
  await dialog.getByLabel("6-digit code").fill(TEST_CODE);
  await dialog.getByRole("button", { name: /Verify & sign in/i }).click();
  await expect(dialog).toBeHidden();
}

async function signedInContext(browser: Browser, baseURL: string | undefined, email: string) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  await signIn(page, email);
  return { context, page };
}

async function readBookingCode(dialog: ReturnType<Page["getByRole"]>): Promise<string> {
  const text = (await dialog.textContent()) ?? "";
  const match = text.match(/FRZ-BK-\d+/);
  expect(match, "booking code should be visible in checkout").not.toBeNull();
  return match![0];
}

function localDateTimeInDays(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

test.describe("Cross-device rendering", () => {
  test("every public page renders cleanly with no overflow, broken images or console errors", async ({ page }) => {
    const guards = attachRuntimeGuards(page);

    for (const route of [
      "/",
      "/experiences/habitat-comedy-underground",
      "/mumbai",
      "/mumbai/date-night",
      "/itineraries",
      "/itineraries/saturday-bandra-date-night-under-5000",
      "/plans",
      "/passport",
      "/bookings",
      "/business",
      "/admin",
      "/terms",
      "/privacy",
      "/refund-policy",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertNoOverflowAndImagesLoaded(page);
    }

    guards.assertClean();
  });

  test("mobile navigation drawer opens and closes via Escape", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Mobile drawer test runs on mobile/tablet viewports");
    const guards = attachRuntimeGuards(page);

    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeHidden();
    guards.assertClean();
  });
});

test.describe("Real-product guarantees (desktop, sequential)", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Stateful flows run once, on desktop-chromium");
  });

  test("no demo, sandbox, refund or third-party-comparison claims anywhere on the public site", async ({ page, request }) => {
    const banned = /demo|sandbox|\bpersona\b|Aarav|Rhea|instant refund|request refund|refund(ed)? (to|within)|free cancellation|cancel(lation)? (up to|until)|BookMyShow|simulat|illustrative|founder cohort/i;

    for (const route of ["/", "/mumbai", "/mumbai/date-night", "/itineraries", "/plans", "/passport", "/bookings", "/business", "/admin", "/experiences/habitat-comedy-underground"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      const text = await page.locator("body").innerText();
      const hit = text.match(banned);
      expect(hit ? `${route}: "${hit[0]}" near "${text.slice(Math.max(0, hit.index! - 40), hit.index! + 60).replace(/\s+/g, " ")}"` : null).toBeNull();
    }

    // The sign-in dialog offers email codes only: no demo personas, no passwords
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Sign in$/i }).first().click();
    const dialog = page.getByRole("dialog", { name: /Sign in with your email/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/demo|persona/i)).toHaveCount(0);
    await expect(dialog.getByLabel(/password/i)).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Removed pages redirect instead of 404ing; removed APIs are gone
    for (const [from, to] of [["/compare-fees", "/mumbai"], ["/architecture", "/"], ["/experiences", "/mumbai"]] as const) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(res.headers()["location"]).toContain(to);
    }
    expect((await request.post("/api/auth/login", { data: { demoRole: "ADMIN" } })).status()).toBe(404);
    expect((await request.post("/api/auth/register", { data: {} })).status()).toBe(404);
    expect((await request.post("/api/bookings/anything/cancel", { data: {} })).status()).toBe(404);
  });

  test("security headers, RBAC and unauthenticated API gates", async ({ request, page }) => {
    const home = await request.get("/");
    expect(home.status()).toBe(200);
    const headers = home.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).not.toMatch(/razorpay/i);
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");

    expect((await request.get("/api/business/inventory")).status()).toBe(401);
    expect((await request.get("/api/admin/overview")).status()).toBe(401);
    expect(
      (await request.post("/api/bookings/initiate", { data: { idempotencyKey: "unauth-test-1234", slotId: "x", quantity: 2 } })).status()
    ).toBe(401);
    expect((await request.get("/api/cron/release-holds")).status()).toBe(401);

    await page.goto("/business", { waitUntil: "networkidle" });
    await expect(page.getByText("Partner or Admin Authentication Required")).toBeVisible();
    await page.goto("/admin", { waitUntil: "networkidle" });
    await expect(page.getByText("Admin Authorization Required")).toBeVisible();
  });

  test("email-code login: wrong code is rejected, right code signs in, new accounts get welcome points", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Sign in$/i }).first().click();
    const dialog = page.getByRole("dialog", { name: /Sign in with your email/i });

    await dialog.getByLabel("Email").fill(`e2e-login-${RUN}@example.test`);
    await dialog.getByRole("button", { name: /Email me a code/i }).click();
    await dialog.getByLabel("6-digit code").fill("111111");
    await dialog.getByRole("button", { name: /Verify & sign in/i }).click();
    await expect(dialog.getByRole("alert")).toContainText(/Incorrect/i);

    await dialog.getByLabel("6-digit code").fill(TEST_CODE);
    await dialog.getByRole("button", { name: /Verify & sign in/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("link", { name: /500 pts/ })).toBeVisible();
    guards.assertClean();
  });

  test("an experience sold on another site links to its real listing instead of taking payment", async ({ page, request }) => {
    const discover = await request.get("/api/discover?radiusKm=25");
    type Item = { slug: string; freezmeId: string; hasLiveInventory: boolean; externalListings: Array<{ url: string; platform: string }> };
    const items = ((await discover.json()) as { items: Item[] }).items;
    const linked = items.find((i) => !i.hasLiveInventory && i.externalListings.length > 0);
    test.skip(!linked, "no catalog item is currently link-out only");
    const listing = linked!.externalListings[0];

    // Never load the real booking site from a test run
    const listingHost = new URL(listing.url).hostname;
    await page.context().route((url) => url.hostname === listingHost, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>external</title>" }),
    );

    const guards = attachRuntimeGuards(page);
    await page.goto(`/experiences/${linked!.slug}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 2, name: /^Book on / })).toBeVisible();
    await expect(page.getByText(/You'll book and pay on .+ Prices, availability and refunds are set there\./).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Book seats/i })).toHaveCount(0);
    await expect(page.locator("#book").getByText(/FREEZME200|Pick a slot/)).toHaveCount(0);

    const link = page.locator(`#book a[href="${listing.url}"]`).first();
    await expect(link).toBeVisible();
    expect(await link.getAttribute("target")).toBe("_blank");
    expect((await link.getAttribute("rel"))!.split(" ")).toEqual(expect.arrayContaining(["noopener", "noreferrer", "nofollow"]));

    // The click is counted (no personal data), and the listing opens in a new tab
    const [beacon, popup] = await Promise.all([
      page.waitForRequest((r) => r.url().endsWith("/api/analytics") && (r.postData() ?? "").includes("OUTBOUND_BOOKING_CLICK")),
      page.waitForEvent("popup"),
      link.click(),
    ]);
    expect(JSON.parse(beacon.postData()!)).toMatchObject({ meta: { platform: listing.platform, freezmeId: linked!.freezmeId, placement: "detail" } });
    expect(popup.url()).toBe(listing.url);
    await popup.close();
    guards.assertClean();
  });

  test("an experience nobody can book is hidden everywhere: no page, no search result, no sitemap entry", async ({ page, request }) => {
    // Seeded with no venue slots and no real listing
    const hidden = "powai-lakeside-craft-bowling";
    expect((await request.get(`/experiences/${hidden}`)).status()).toBe(404);
    expect((await request.get(`/api/experiences/${hidden}`)).status()).toBe(404);
    const discover = (await (await request.get("/api/discover?radiusKm=50")).json()) as {
      items: Array<{ slug: string; hasLiveInventory: boolean; externalListings: unknown[] }>;
    };
    expect(discover.items.map((i) => i.slug)).not.toContain(hidden);
    for (const item of discover.items) {
      expect(item.hasLiveInventory || item.externalListings.length > 0, `${item.slug} must be bookable somewhere`).toBe(true);
    }
    expect(await (await request.get("/sitemap.xml")).text()).not.toContain(`/experiences/${hidden}`);

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByText("Neon Bowling Lanes", { exact: false })).toHaveCount(0);
  });

  test("full purchase: inline email sign-in, server-validated coupon, hold, payment, confirmation, final-sale bookings", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });

    const slotCard = page.locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" });
    await slotCard.getByRole("button", { name: /Book seats/i }).click();

    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await expect(checkout).toBeVisible();

    // Coupon rules are enforced by the server, not hardcoded in the page
    await checkout.getByPlaceholder("Have a code?").fill("NOT-A-REAL-CODE");
    await checkout.getByRole("button", { name: "Apply" }).click();
    await expect(checkout.getByRole("status")).toContainText(/isn't valid/i);
    await checkout.getByPlaceholder("Have a code?").fill("freezme200");
    await checkout.getByRole("button", { name: "Apply" }).click();
    await expect(checkout.getByRole("status")).toContainText(/Coupon applied: −₹200/);

    // Not signed in yet: inline passwordless verification, no demo shortcut
    await checkout.getByRole("button", { name: /Hold my seats/i }).click();
    await expect(checkout.getByText(/Continue as Demo/i)).toHaveCount(0);
    await checkout.getByPlaceholder(/Enter your email/i).fill(CONSUMER_EMAIL);
    await checkout.getByRole("button", { name: /Send 6-Digit Code/i }).click();
    await checkout.getByPlaceholder("6-digit code", { exact: true }).fill(TEST_CODE);
    await checkout.getByRole("button", { name: /Verify & Lock Hold/i }).click();

    await expect(checkout.getByText(/Your seats are held for 10 minutes/i)).toBeVisible();
    await expect(checkout.getByText(/final sale/i)).toBeVisible();
    await expect(checkout.getByText(/sandbox|demo|razorpay|cashfree/i)).toHaveCount(0);
    await checkout.getByRole("button", { name: /Pay ₹998 securely/i }).click();
    await expect(checkout.getByText("Booking confirmed")).toBeVisible();

    const code = await readBookingCode(checkout);
    await checkout.getByRole("link", { name: /View my bookings/i }).click();
    await expect(page).toHaveURL(/\/bookings/);

    const card = page.locator("article", { hasText: code });
    await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
    await expect(card.getByText(/All sales are final/i)).toBeVisible();
    await expect(card.getByRole("button", { name: /cancel|refund/i })).toHaveCount(0);
    const cardText = await card.innerText();
    expect(cardText).not.toMatch(/commission|payout|net /i);

    // Using the same coupon again on this account is refused by the server
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });
    await page.locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" }).getByRole("button", { name: /Book seats/i }).click();
    const again = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await again.getByPlaceholder("Have a code?").fill("FREEZME200");
    await again.getByRole("button", { name: "Apply" }).click();
    await expect(again.getByRole("status")).toContainText(/already used/i);

    guards.assertClean();
  });

  test("closing checkout releases the held seats; the booking shows as released", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await signIn(page, CONSUMER_EMAIL);
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });

    const slotCard = page.locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" });
    const seatsBefore = await slotCard.getByText(/seats left/).innerText();

    await slotCard.getByRole("button", { name: /Book seats/i }).click();
    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await checkout.getByRole("button", { name: /Hold my seats/i }).click();
    await expect(checkout.getByText(/Your seats are held/i)).toBeVisible();
    const code = await readBookingCode(checkout);

    await page.keyboard.press("Escape");
    await expect(checkout).toBeHidden();

    await page.goto("/bookings", { waitUntil: "networkidle" });
    const card = page.locator("article", { hasText: code });
    await expect(card.getByText("Released", { exact: true })).toBeVisible();
    await expect(card.getByRole("button", { name: /Complete payment/i })).toHaveCount(0);

    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });
    const seatsAfter = await page
      .locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" })
      .getByText(/seats left/)
      .innerText();
    expect(seatsAfter).toBe(seatsBefore);
  });

  test("resuming an unpaid hold from My Bookings completes payment", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await signIn(page, `e2e-resume-${RUN}@example.test`);
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });

    await page.locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" }).getByRole("button", { name: /Book seats/i }).click();
    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await checkout.getByRole("button", { name: /Hold my seats/i }).click();
    await expect(checkout.getByText(/Your seats are held/i)).toBeVisible();
    const code = await readBookingCode(checkout);

    // Navigate away without closing the dialog: the hold stays alive and can be resumed
    await page.goto("/bookings", { waitUntil: "networkidle" });
    const card = page.locator("article", { hasText: code });
    await expect(card.getByText("Awaiting payment", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: /Complete payment/i }).click();
    await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
  });

  test("Passport Pro upgrade and preference graph", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/passport", { waitUntil: "networkidle" });
    await expect(page.getByText("Access your Freezme Passport")).toBeVisible();
    await signIn(page, `e2e-pro-${RUN}@example.test`);

    await page.getByRole("button", { name: /Activate Passport Pro/i }).click();
    await expect(page.getByText("PRO UNLOCKED")).toBeVisible();

    await page.getByRole("button", { name: /Save taste profile/i }).click();
    await expect(page.getByText(/Taste profile saved/i)).toBeVisible();
    guards.assertClean();
  });

  test("venue partners only manage their own inventory and must give a real slot date", async ({ browser, baseURL }) => {
    const a = await signedInContext(browser, baseURL, PARTNER_A);
    await a.page.goto("/business", { waitUntil: "networkidle" });
    await expect(a.page.getByText(/Your bookable experiences/)).toBeVisible();

    // Add a slot with a real start time through the UI
    await a.page.getByRole("button", { name: /Add Live Slot/i }).click();
    await a.page.getByPlaceholder("e.g. Sun • 6:30 PM Golden Hour").fill(`E2E added slot ${RUN}`);
    await a.page.locator("input[type='datetime-local']").fill(localDateTimeInDays(5));
    await a.page.getByRole("button", { name: /Add Direct Live Slot/i }).click();
    await expect(a.page.getByText(/Added live slot/i)).toBeVisible();

    const aInventory = await a.page.request.get("/api/business/inventory");
    const aData = (await aInventory.json()) as { experiences: Array<{ id: string }> };
    expect(aData.experiences.length).toBeGreaterThan(0);
    const foreignExperienceId = aData.experiences[0].id;

    // A slot without a valid future start is refused
    const past = await a.page.request.post("/api/business/inventory", {
      data: { mode: "ADD_SLOT", experienceId: foreignExperienceId, slotLabel: "Past slot", startsAt: new Date(Date.now() - 3600_000).toISOString(), basePriceInr: 500, availableUnits: 5 },
    });
    expect(past.status()).toBe(400);

    // Partner B is a different venue: sees nothing of A and cannot add slots to A's listing
    const b = await signedInContext(browser, baseURL, PARTNER_B);
    const bInventory = await b.page.request.get("/api/business/inventory");
    expect(bInventory.status()).toBe(200);
    expect(((await bInventory.json()) as { experiences: unknown[] }).experiences).toHaveLength(0);
    const hijack = await b.page.request.post("/api/business/inventory", {
      data: { mode: "ADD_SLOT", experienceId: foreignExperienceId, slotLabel: "Hijack", startsAt: new Date(Date.now() + 5 * 86400_000).toISOString(), basePriceInr: 500, availableUnits: 5 },
    });
    expect(hijack.status()).toBe(403);

    await a.context.close();
    await b.context.close();
  });

  test("only allow-listed emails get admin; other signed-in users are refused", async ({ browser, baseURL }) => {
    const consumer = await signedInContext(browser, baseURL, `e2e-notadmin-${RUN}@example.test`);
    expect((await consumer.page.request.get("/api/admin/overview")).status()).toBe(403);
    await consumer.page.goto("/admin", { waitUntil: "networkidle" });
    await expect(consumer.page.getByText("Admin Authorization Required")).toBeVisible();
    await consumer.context.close();

    const admin = await signedInContext(browser, baseURL, ADMIN_EMAIL);
    await admin.page.goto("/admin", { waitUntil: "networkidle" });
    await expect(admin.page.getByText(/MarketplacePartner Adapters/)).toBeVisible();
    await expect(admin.page.getByText(/Analytics Funnel Telemetry/i)).toBeVisible();
    const overview = (await (await admin.page.request.get("/api/admin/overview")).json()) as {
      validationMetrics: { gmvInr: number };
    };
    expect(typeof overview.validationMetrics.gmvInr).toBe("number");
    await admin.context.close();
  });

  test("public venue application is captured", async ({ page }) => {
    await page.goto("/business", { waitUntil: "networkidle" });
    await page.getByPlaceholder("Venue / Studio / Organizer Name").fill(`E2E Vinyl Lounge ${RUN}`);
    await page.getByPlaceholder("Your Name & Role").fill("Founder");
    await page.getByPlaceholder("Business email").fill(`venue-${RUN}@example.test`);
    await page.getByRole("button", { name: /Submit Venue Partnership Inquiry/i }).click();
    await expect(page.getByText(/Application received for E2E Vinyl Lounge/i)).toBeVisible();
  });

  test("group plan: create an open table, claim a seat, vote, and only the host can lock it", async ({ page, request }) => {
    const guards = attachRuntimeGuards(page);
    const title = `E2E Juhu Sunset Crew ${RUN}`;

    await page.goto("/plans", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Create New Group Plan/i }).click();
    const dialog = page.getByRole("dialog", { name: "Create New Group Plan" });
    const textInputs = dialog.locator("input[type='text']");
    await textInputs.nth(0).fill(title);
    await textInputs.nth(2).fill("Priyanka");
    await page.getByRole("button", { name: /Launch Shareable Voting Room/i }).click();

    await expect(page).toHaveURL(/\/plans\/e2e-juhu-sunset-crew/);
    const planUrl = page.url();
    const slug = new URL(planUrl).pathname.split("/").pop()!;

    // Visitors see only people who actually joined: the host, nobody invented
    await expect(page.getByText(/Nisha|Siddharth|Meera|Tanya|Devansh/)).toHaveCount(0);

    // Dynamic share card + metadata exist for the real plan
    expect(await page.locator('meta[property="og:title"]').getAttribute("content")).toContain("E2E Juhu Sunset Crew");
    expect((await request.get(`/plans/${slug}/opengraph-image`)).status()).toBe(200);

    // A stranger cannot lock someone else's plan
    expect((await request.patch(`/api/plans/${slug}`, { data: { status: "LOCKED" } })).status()).toBe(403);

    // The open table shows up on the home page with a claimable seat
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator("article", { hasText: title });
    await card.getByRole("button", { name: /Claim Solo Seat/i }).click();
    await card.getByPlaceholder("Your first name").fill("Mehek");
    await card.getByPlaceholder(/1-line intro/i).fill("New to Juhu!");
    await card.getByRole("button", { name: /Confirm Seat/i }).click();
    await expect(card.getByText(/Seat claimed for Mehek/i)).toBeVisible();

    // The host (creator cookie) can lock the plan
    await page.goto(planUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Lock Winning Plan/i }).click();
    await expect(page.getByText("Status: LOCKED")).toBeVisible();
    guards.assertClean();
  });

  test("the planner builds a plan from a prompt, syncs party and budget, and checks real availability", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: /Plan a birthday celebration for 6 friends in Bandra under ₹8,000/i }).click();
    await expect(page.getByLabel("Party size")).toHaveValue("6");
    await expect(page.getByLabel("Total budget in INR")).toHaveValue("8000");

    await page.getByRole("button", { name: /Check availability/i }).click();
    await expect(page.getByText(/Venue-confirmed slots|Estimated prices/).first()).toBeVisible();

    await page.getByPlaceholder(/Search comedy, rooftop/i).fill("Habitat");
    await page.getByRole("button", { name: /^Search$/i }).click();
    await expect(page.getByText("Live comedy at The Habitat, Khar").first()).toBeVisible();

    await page.locator("article", { hasText: "Live comedy at The Habitat, Khar" }).getByRole("button", { name: /See slots/i }).click();
    const drawer = page.getByRole("dialog", { name: "Experience details and slots" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("E2E Habitat Box Office")).toBeVisible();
    // Slots come only from verified venues; other sites appear only as links to real listings, never as fake suppliers
    await expect(drawer.getByText(/BookMyShow|District by|District app|District feed/)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    guards.assertClean();
  });

  test("a typed request sets party and budget, fields changed afterwards win, and no other visitor sees it", async ({ page, browser, baseURL }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });
    const build = page.getByRole("button", { name: /Build Mumbai Plan/i });
    const planned = async () => {
      const [res] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith("/api/concierge") && r.request().method() === "POST"),
        build.click(),
      ]);
      expect(res.status()).toBe(200);
      return ((await res.json()) as { itinerary: { partySize: number; budgetInr: number } }).itinerary;
    };

    // The form's defaults (2 guests, ₹5,000) must not override what the person typed
    const marker = `private note ${RUN}`;
    await page.getByLabel("Describe your ideal Mumbai plan").fill(`Dinner for 3 in Colaba, budget ₹6,500 (${marker})`);
    const typed = await planned();
    expect([typed.partySize, typed.budgetInr]).toEqual([3, 6500]);
    await expect(page.getByLabel("Party size")).toHaveValue("3");
    await expect(page.getByLabel("Total budget in INR")).toHaveValue("6500");

    // A field changed after typing overrides the text
    await page.getByLabel("Party size").selectOption("5");
    const pinned = await planned();
    expect([pinned.partySize, pinned.budgetInr]).toEqual([5, 6500]);

    // Someone else's homepage shows a curated plan, never this visitor's words
    const stranger = await browser.newContext({ baseURL });
    const strangerPage = await stranger.newPage();
    await strangerPage.goto("/", { waitUntil: "networkidle" });
    await expect(strangerPage.getByText(marker)).toHaveCount(0);
    const listed = (await (await strangerPage.request.get("/api/concierge")).json()) as { itineraries: Array<{ prompt: string }> };
    expect(listed.itineraries.length).toBeGreaterThan(0);
    expect(listed.itineraries.some((i) => i.prompt.includes(marker))).toBe(false);
    await stranger.close();
    guards.assertClean();
  });

  test("a plan's Book Stop checks out the whole party; paying earns Passport points and counts in admin GMV", async ({ page, browser, baseURL }) => {
    const guards = attachRuntimeGuards(page);
    const admin = await signedInContext(browser, baseURL, ADMIN_EMAIL);
    const gmv = async () =>
      ((await (await admin.page.request.get("/api/admin/overview")).json()) as { validationMetrics: { gmvInr: number } })
        .validationMetrics.gmvInr;
    const gmvBefore = await gmv();

    await page.goto("/", { waitUntil: "networkidle" });
    await signIn(page, `e2e-planner-${RUN}@example.test`);
    await page.getByLabel("Describe your ideal Mumbai plan").fill("Stand-up comedy night for 3 in Khar");
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/concierge") && r.request().method() === "POST"),
      page.getByRole("button", { name: /Build Mumbai Plan/i }).click(),
    ]);
    expect(res.status()).toBe(200);

    const stop = page
      .locator("div")
      .filter({ has: page.getByRole("heading", { level: 3, name: "Live comedy at The Habitat, Khar" }) })
      .filter({ has: page.getByRole("button", { name: /Book Stop/i }) })
      .last();
    await stop.getByRole("button", { name: /Book Stop/i }).click();

    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await expect(checkout).toBeVisible();
    await checkout.getByRole("button", { name: /Hold my seats/i }).click();
    await expect(checkout.getByText(/Your seats are held/i)).toBeVisible();
    // The plan was for 3, so the checkout holds 3 seats (not the form's default of 2)
    await expect(checkout.getByText("3 seats reserved while you pay")).toBeVisible();
    await expect(checkout.getByText(/Includes GST and all fees/i).first()).toBeVisible();
    await checkout.getByRole("button", { name: /Pay ₹[\d,]+ securely/i }).click();
    await expect(checkout.getByText("Booking confirmed")).toBeVisible();
    const code = await readBookingCode(checkout);

    // Booking the same stop again starts a fresh checkout, not the last receipt
    await page.keyboard.press("Escape");
    await expect(checkout).toBeHidden();
    await stop.getByRole("button", { name: /Book Stop/i }).click();
    await expect(checkout.getByRole("button", { name: /Hold my seats/i })).toBeVisible();
    await expect(checkout.getByText("Booking confirmed")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(checkout).toBeHidden();

    const mine = (await (await page.request.get("/api/bookings")).json()) as {
      bookings: Array<{ freezmeBookingCode: string; quantity: number; totalPaidInr: number; status: string }>;
    };
    const booked = mine.bookings.find((b) => b.freezmeBookingCode === code);
    expect(booked, "the paid booking is in My Bookings").toBeDefined();
    expect(booked).toMatchObject({ quantity: 3, status: "CONFIRMED" });

    await page.goto("/passport", { waitUntil: "networkidle" });
    await expect(page.getByText(/reward for Live comedy at The Habitat, Khar/)).toBeVisible();

    expect(await gmv()).toBeGreaterThanOrEqual(gmvBefore + booked!.totalPaidInr);
    await admin.context.close();
    guards.assertClean();
  });

  test("a concierge plan becomes a group vote: voters must give a name, votes survive a reload, a friend's vote never replaces yours", async ({ page, browser, baseURL }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Turn into Group Plan \(Vote\)/i }).click();
    await expect(page).toHaveURL(/\/plans\/[a-z0-9-]+$/);
    const planUrl = page.url();
    await expect(page.getByRole("button", { name: /Copy Shareable Link/i })).toBeVisible();

    // A signed-out visitor is asked for a name; nobody's vote is filed under an invented one
    const nameField = page.getByLabel("Your name:");
    await expect(nameField).toHaveValue("");
    await page.getByTitle("Love (+2)").first().click();
    await expect(page.getByText(/Add your name at the top first/i)).toBeVisible();
    await expect(nameField).toBeFocused();

    const me = `Asha ${RUN}`;
    await nameField.fill(me);
    await page.getByTitle("Love (+2)").first().click();
    await expect(page.getByText(`${me} · LOVE`).first()).toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(`${me} · LOVE`).first()).toBeVisible();

    // A friend opens the shared link and votes under their own name
    const friend = await browser.newContext({ baseURL });
    const friendPage = await friend.newPage();
    await friendPage.goto(planUrl, { waitUntil: "networkidle" });
    await friendPage.getByLabel("Your name:").fill(`Kabir ${RUN}`);
    await friendPage.getByTitle("Veto (-2)").first().click();
    await expect(friendPage.getByText(`Kabir ${RUN} · VETO`).first()).toBeVisible();
    await expect(friendPage.getByText(`${me} · LOVE`).first()).toBeVisible();
    await friend.close();
    guards.assertClean();
  });

  test("lead capture: the ₹200-off strip and the home waitlist save the email and only promise an email that was sent", async ({ page, request }) => {
    const guards = attachRuntimeGuards(page);
    expect((await request.post("/api/waitlist", { data: { name: "No Email", email: "not-an-email" } })).status()).toBe(400);

    await page.goto("/itineraries", { waitUntil: "networkidle" });
    const strip = page.getByRole("region", { name: "Free Mumbai Weekend Plan & Coupon" });
    await strip.getByLabel("Your name for ₹200 Freezme coupon").fill("Lead Tester");
    await strip.getByLabel("Email for ₹200 Freezme coupon").fill(`lead-${RUN}@example.test`);
    await strip.getByRole("button", { name: /Email Me ₹200 Off/i }).click();
    // No email provider is configured for the test server, so the page must give the code instead
    await expect(strip.getByText(/You're on the list\. Use code FREEZME200/)).toBeVisible();
    await expect(strip.getByText(/Check your inbox/i)).toHaveCount(0);

    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByLabel("Full name for waitlist").fill("Waitlist Tester");
    await page.getByLabel("Email for waitlist").fill(`waitlist-${RUN}@example.test`);
    await page.getByRole("button", { name: /Send My FREEZME200 Code/i }).click();
    await expect(page.getByText(/You're in! Use code FREEZME200/)).toBeVisible();
    await expect(page.getByText(/explorers subscribed/i)).toHaveCount(0);
    guards.assertClean();
  });

  test("discovery: a category narrows the results, and a search with no matches offers a way back", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });
    const cards = page.locator("article").filter({ has: page.getByRole("button", { name: /See slots|Get notified|Details/i }) });
    const discovered = () => page.waitForResponse((r) => r.url().includes("/api/discover") && r.status() === 200);

    await Promise.all([discovered(), page.getByRole("button", { name: "Events", exact: true }).click()]);
    await expect(cards.first()).toBeVisible();
    for (const text of await cards.allInnerTexts()) expect(text).toContain("EVENTS");

    await page.getByLabel("Search Mumbai experiences").fill(`zzqx-${RUN}`);
    await Promise.all([discovered(), page.getByRole("button", { name: /^Search$/i }).click()]);
    await expect(page.getByText("No Mumbai experiences match those filters.")).toBeVisible();
    await Promise.all([discovered(), page.getByRole("button", { name: "Show All Mumbai Experiences" }).click()]);
    await expect(cards.first()).toBeVisible();
    await expect(page.getByLabel("Search Mumbai experiences")).toHaveValue("");
    guards.assertClean();
  });

  test("ready-made plans and guides lead into a concierge plan built for that request, and on to a bookable listing", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/itineraries", { waitUntil: "networkidle" });
    await page.locator('a[href^="/itineraries/"]').first().click();
    await expect(page).toHaveURL(/\/itineraries\/[a-z0-9-]+/);

    // "Customize this plan" builds that plan on arrival; nobody has to press Build again
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/concierge") && r.request().method() === "POST"),
      page.getByRole("link", { name: /Customize this plan/i }).click(),
    ]);
    expect(res.status()).toBe(200);
    const built = ((await res.json()) as { itinerary: { prompt: string; partySize: number; budgetInr: number } }).itinerary;
    await expect(page).toHaveURL(/\/\?prompt=/);
    expect(built.prompt).toBe(new URL(page.url()).searchParams.get("prompt")?.trim());
    await expect(page.getByText(`Prompt: “${built.prompt}”`)).toBeVisible();
    await expect(page.getByLabel("Party size")).toHaveValue(String(built.partySize));
    await expect(page.getByLabel("Total budget in INR")).toHaveValue(String(built.budgetInr));

    await page.goto("/mumbai", { waitUntil: "networkidle" });
    await page.locator('a[href="/mumbai/date-night"]').first().click();
    await expect(page).toHaveURL(/\/mumbai\/date-night$/);
    const listing = page.locator('main a[href^="/experiences/"]').first();
    const href = (await listing.getAttribute("href"))!;
    await listing.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Pick a slot|Where to book|Not open for online booking yet/).first()).toBeVisible();
    guards.assertClean();
  });

  test("signed-out visitors can sign in from My Bookings and Passport, and signing out ends the session", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/bookings", { waitUntil: "networkidle" });
    await expect(page.getByText("Sign in to see your bookings")).toBeVisible();
    await page.getByRole("button", { name: /Sign in with email/i }).click();
    await completeSignInDialog(page, `e2e-gate-${RUN}@example.test`);
    await expect(page.getByText("Sign in to see your bookings")).toHaveCount(0);

    await page.goto("/passport", { waitUntil: "networkidle" });
    await expect(page.getByText("Access your Freezme Passport")).toHaveCount(0);
    await expect(page.getByText(/Points History \(\d+\)/)).toBeVisible();

    await page.locator('button[aria-label="Sign out"]:visible').click();
    await expect(page.getByText("Access your Freezme Passport")).toBeVisible();
    const after = (await (await page.request.get("/api/bookings")).json()) as { authenticated: boolean };
    expect(after.authenticated).toBe(false);
    guards.assertClean();
  });

  test("a ready-made plan books in one go: sign in from the plan, hold its stops together, closing gives seats back, one payment confirms all", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    type Mine = { bookings: Array<{ freezmeBookingCode: string; quantity: number; totalPaidInr: number; status: string }> };
    const myBookings = async () => ((await (await page.request.get("/api/bookings")).json()) as Mine).bookings;

    await page.goto("/itineraries/saturday-bandra-date-night-under-5000", { waitUntil: "networkidle" });
    const open = async () => {
      await page.getByRole("button", { name: "Book this plan" }).click();
      const dialog = page.getByRole("dialog", { name: "Book whole plan" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/Checking live slots/)).toHaveCount(0);
      // Keep the two test slots (coffee tasting, then the comedy show) and leave the rooftop supper out
      for (const box of await dialog.getByRole("checkbox", { name: /^Include / }).all()) {
        const name = (await box.getAttribute("aria-label")) ?? "";
        if (!/Subko|Habitat/.test(name)) await box.uncheck();
      }
      for (const [stop, slot] of [[/Slot for .*Subko/, "E2E Sat • 6:00 PM Tasting"], [/Slot for .*Habitat/, "E2E Sat • 8:00 PM Showcase"]] as const) {
        const select = dialog.getByLabel(stop);
        await select.selectOption((await select.locator("option", { hasText: slot }).getAttribute("value"))!);
      }
      return dialog;
    };

    // Signed out, the plan asks for sign-in; dismissing sign-in leaves the plan open
    let dialog = await open();
    await dialog.getByRole("button", { name: "Sign in to hold your seats" }).click();
    const signInDialog = page.getByRole("dialog", { name: /Sign in with your email/i });
    await expect(signInDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(signInDialog).toBeHidden();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Sign in to hold your seats" }).click();
    await completeSignInDialog(page, `e2e-whole-plan-${RUN}@example.test`);

    // 2 guests × (₹450 + ₹599), all fees included
    const hold = dialog.getByRole("button", { name: "Hold 2 stops · ₹2,098" });
    await expect(dialog.getByText("Includes GST and all fees")).toBeVisible();
    await hold.click();
    await expect(dialog.getByText("Seats held for all 2 stops")).toBeVisible();
    const heldCodes = [...((await dialog.textContent()) ?? "").matchAll(/FRZ-BK-\d+/g)].map((m) => m[0]);
    expect(new Set(heldCodes).size).toBe(2);

    // Closing before paying gives every seat back
    await dialog.getByRole("button", { name: "Close plan checkout" }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(async () => (await myBookings()).filter((b) => heldCodes.includes(b.freezmeBookingCode)).map((b) => b.status).sort())
      .toEqual(["CANCELLED", "CANCELLED"]);

    // Hold again and pay once for both stops
    dialog = await open();
    await dialog.getByRole("button", { name: "Hold 2 stops · ₹2,098" }).click();
    await expect(dialog.getByText("Seats held for all 2 stops")).toBeVisible();
    await expect(dialog.getByRole("link", { name: "terms" })).toHaveAttribute("href", "/terms");
    await expect(dialog.getByRole("link", { name: "refund policy" })).toHaveAttribute("href", "/refund-policy");
    await dialog.getByRole("button", { name: "Pay ₹2,098 securely" }).click();
    await expect(dialog.getByText("You're booked for 2 stops")).toBeVisible();
    const paidCodes = [...((await dialog.textContent()) ?? "").matchAll(/FRZ-BK-\d+/g)].map((m) => m[0]);
    expect(new Set(paidCodes).size).toBe(2);

    const paid = (await myBookings()).filter((b) => paidCodes.includes(b.freezmeBookingCode));
    expect(paid.map((b) => [b.status, b.quantity])).toEqual([["CONFIRMED", 2], ["CONFIRMED", 2]]);
    expect(paid.reduce((sum, b) => sum + b.totalPaidInr, 0)).toBe(2098);
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toBeHidden();
    guards.assertClean();
  });

  test("home: the plan's Book whole plan checks live slots per stop, and the experience list starts short with a Show all", async ({ page }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Book whole plan" }).click();
    const dialog = page.getByRole("dialog", { name: "Book whole plan" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Checking live slots/)).toHaveCount(0);
    expect(
      (await dialog.getByRole("checkbox", { name: /^Include / }).count()) +
        (await dialog.getByText(/^(Not bookable online yet|Booked on .+)$/).count()),
    ).toBeGreaterThanOrEqual(2);
    await expect(dialog.getByRole("button", { name: "Sign in to hold your seats" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // CSS match (not a role query), so the cards hidden behind "Show all" are counted too
    const cards = page.locator("article").filter({ has: page.locator("button", { hasText: /See slots|Get notified|Details/i }) });
    const total = await cards.count();
    expect(total, "the home page lists the bookable experiences").toBeGreaterThan(0);
    if (total > 6) {
      await expect(cards.filter({ visible: true })).toHaveCount(6);
      await page.getByRole("button", { name: `Show all ${total} experiences` }).click();
    }
    await expect(cards.filter({ visible: true })).toHaveCount(total);
    await expect(page.getByRole("button", { name: /^Show all \d+ experiences$/ })).toHaveCount(0);
    guards.assertClean();
  });

  test("terms, privacy and refund policy pages are linked from every page and say what a buyer needs", async ({ page, request }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });
    const policies = page.getByRole("navigation", { name: "Policies" });
    for (const [link, path, heading] of [
      ["Terms", "/terms", "Terms of use"],
      ["Privacy", "/privacy", "Privacy policy"],
      ["Cancellation & refunds", "/refund-policy", "Cancellation & refund policy"],
    ] as const) {
      await policies.getByRole("link", { name: link, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
      expect((await request.get(path)).status()).toBe(200);
    }
    await expect(page.getByText(/final sale/i).first()).toBeVisible();
    await expect(policies.getByRole("link", { name: "Contact" })).toHaveAttribute("href", /^mailto:\S+@\S+/);
    guards.assertClean();
  });

  test("unknown links get a real 404 with a way back into planning", async ({ page, request }) => {
    for (const path of [
      "/experiences/nonexistent-show",
      "/plans/nonexistent-plan",
      "/itineraries/nonexistent-plan",
      "/mumbai/nonexistent-guide",
      "/nonexistent-page",
    ]) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
    await page.goto("/experiences/nonexistent-show");
    await expect(page.getByRole("heading", { level: 1, name: /didn.t make it to Mumbai/ })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Plan my evening" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("every internal link on the main pages resolves", async ({ page, request }) => {
    const paths = new Set<string>();
    for (const route of [
      "/",
      "/mumbai",
      "/mumbai/date-night",
      "/itineraries",
      "/itineraries/saturday-bandra-date-night-under-5000",
      "/plans",
      "/experiences/habitat-comedy-underground",
      "/business",
      "/passport",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      for (const href of await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") ?? ""))) {
        const path = href.split("#")[0];
        if (path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/api/")) paths.add(path);
      }
    }
    expect(paths.size).toBeGreaterThan(20);
    expect([...paths]).toEqual(expect.arrayContaining(["/terms", "/privacy", "/refund-policy"]));
    const broken: string[] = [];
    for (const path of paths) {
      const status = (await request.get(path)).status();
      if (status >= 400) broken.push(`${status} ${path}`);
    }
    expect(broken).toEqual([]);
  });

  test("SEO: sitemap, robots, manifest, structured data, OG cards; removed pages are not indexed", async ({ page, request }) => {
    const guards = attachRuntimeGuards(page);

    const [robotsRes, sitemapRes, manifestRes] = await Promise.all([
      request.get("/robots.txt"),
      request.get("/sitemap.xml"),
      request.get("/manifest.webmanifest"),
    ]);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain("Sitemap:");
    expect(robotsTxt).toContain("/admin");
    expect(robotsTxt).not.toContain("/compare-fees");
    expect(robotsTxt).toContain("Disallow: /*?prompt=");

    const sitemapXml = await sitemapRes.text();
    for (const path of ["/mumbai", "/itineraries", "/itineraries/saturday-bandra-date-night-under-5000", "/experiences/habitat-comedy-underground", "/mumbai/date-night", "/mumbai/bandra-date-night", "/mumbai/under-1000", "/terms", "/privacy", "/refund-policy"]) {
      expect(sitemapXml).toContain(path);
    }
    expect(sitemapXml).not.toContain("/compare-fees");
    expect(sitemapXml).not.toContain("/architecture");
    expect(sitemapXml).not.toContain("/plans/solo-coffee-bandra");

    expect((await request.get("/freezme-mumbai-2026-indexnow-v1.txt")).status()).toBe(200);
    expect(((await manifestRes.json()) as { name?: string }).name).toContain("Freezme");

    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: /Live comedy at The Habitat, Khar/i })).toBeVisible();
    await expect(page.getByText("Pick a slot")).toBeVisible();
    await expect(page.getByRole("link", { name: /Share on WhatsApp/i })).toBeVisible();
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toContain("/experiences/habitat-comedy-underground");
    expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThanOrEqual(3);
    const title = await page.title();
    expect(title).not.toMatch(/★|Compare Tickets/);
    // Seed ratings are not real reviews, so they must not be shown or marked up
    await expect(page.getByText(/\(\d{2,}\)/)).toHaveCount(0);
    const ld = (await page.locator('script[type="application/ld+json"]').allInnerTexts()).join(" ");
    expect(ld).not.toContain("aggregateRating");
    const expOg = await request.get("/experiences/habitat-comedy-underground/opengraph-image");
    expect(expOg.status()).toBe(200);
    expect(expOg.headers()["content-type"]).toContain("image/png");

    await page.goto("/itineraries/saturday-bandra-date-night-under-5000", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: /Saturday Date Plan/i })).toBeVisible();
    const itinOg = await request.get("/itineraries/saturday-bandra-date-night-under-5000/opengraph-image");
    expect(itinOg.status()).toBe(200);

    await page.goto("/mumbai/date-night", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Best Date Night Experiences/i })).toBeVisible();
    guards.assertClean();
  });
});

test.describe("Phones and tablets", () => {
  test("on phones, an experience page keeps the price and a booking button on screen until the slots are in view", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile-"), "The quick booking bar is a phone layout");
    const guards = attachRuntimeGuards(page);
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });

    const bar = page.getByRole("region", { name: "Quick booking" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText(/From ₹[\d,]+/)).toBeVisible();
    await expect(bar.getByText(/GST and fees included/)).toBeVisible();
    const box = (await bar.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.y + box.height).toBeGreaterThanOrEqual(viewport.height - 2);
    expect(box.width).toBeLessThanOrEqual(viewport.width + 1);

    await bar.getByRole("button", { name: "Pick a slot" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Pick a slot" })).toBeInViewport();
    await expect(bar).toBeHidden();
    guards.assertClean();
  });

  test("buying seats works end to end and the pay button fits the screen", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "desktop-chromium", "The desktop purchase is covered above");
    const guards = attachRuntimeGuards(page);
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });
    await page
      .locator("div.rounded-2xl", { hasText: "E2E Sat • 8:00 PM Showcase" })
      .getByRole("button", { name: /Book seats/i })
      .click();

    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await expect(checkout).toBeVisible();
    await checkout.getByRole("button", { name: /Hold my seats/i }).click();
    await checkout.getByPlaceholder(/Enter your email/i).fill(`e2e-${testInfo.project.name}-${RUN}@example.test`);
    await checkout.getByRole("button", { name: /Send 6-Digit Code/i }).click();
    await checkout.getByPlaceholder("6-digit code", { exact: true }).fill(TEST_CODE);
    await checkout.getByRole("button", { name: /Verify & Lock Hold/i }).click();
    await expect(checkout.getByText(/Your seats are held for 10 minutes/i)).toBeVisible();

    const pay = checkout.getByRole("button", { name: /Pay ₹[\d,]+ securely/i });
    await pay.scrollIntoViewIfNeeded();
    const box = (await pay.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    await pay.click();
    await expect(checkout.getByText("Booking confirmed")).toBeVisible();
    await readBookingCode(checkout);
    guards.assertClean();
  });
});
