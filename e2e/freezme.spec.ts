import { expect, test, type Page } from "@playwright/test";

function attachRuntimeGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    const url = res.url();
    // Ignore intentional 401/403 assertions triggered by VAPT/RBAC checks inside fetch
    if (res.status() >= 500 || (res.status() === 404 && !url.includes("nonexistent"))) {
      failedRequests.push(`${res.status()} ${url}`);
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
    const brokenImgs = imgs
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute("src"));
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      imgCount: imgs.length,
      brokenImgs,
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.brokenImgs).toEqual([]);
}

test.describe("Freezme Cross-Device Compatibility & Core Rendering", () => {
  test("renders all key pages cleanly without overflow, broken images, or console errors", async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    for (const route of [
      "/",
      "/experiences/habitat-comedy-underground",
      "/mumbai/date-night",
      "/itineraries",
      "/itineraries/saturday-bandra-date-night-under-5000",
      "/plans",
      "/plans/solo-coffee-bandra",
      "/passport",
      "/bookings",
      "/business",
      "/admin",
      "/architecture",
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

test.describe("Freezme Full End-to-End User Flows & VAPT Verification", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-chromium",
      "Stateful multi-step mutation E2E runs sequentially on desktop-chromium"
    );
  });

  test("enforces VAPT security headers, RBAC gates, and host authorization", async ({
    request,
    page,
  }) => {
    // 1. Security headers check
    const homeRes = await request.get("/");
    expect(homeRes.status()).toBe(200);
    const headers = homeRes.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");

    // 2. Unauthenticated RBAC protection on Partner, Admin & Booking Initiate endpoints
    const bizRes = await request.get("/api/business/inventory");
    expect(bizRes.status()).toBe(401);

    const adminRes = await request.get("/api/admin/overview");
    expect(adminRes.status()).toBe(401);

    const unauthBookRes = await request.post("/api/bookings/initiate", {
      data: { idempotencyKey: "unauth-test-1234", slotId: "fake", quantity: 2 },
    });
    expect(unauthBookRes.status()).toBe(401);

    // 3. Unauthorized plan lock attempt blocked with 403
    const hijackPlan = await request.patch("/api/plans/bandra-saturday-crew", {
      data: { status: "LOCKED" },
    });
    expect(hijackPlan.status()).toBe(403);

    // 4. UI gates hide sensitive panels until signed in with proper role
    await page.goto("/business", { waitUntil: "networkidle" });
    await expect(page.getByText("Partner or Admin Authentication Required")).toBeVisible();

    await page.goto("/admin", { waitUntil: "networkidle" });
    await expect(page.getByText("Admin Authorization Required")).toBeVisible();
  });

  test("AI Concierge prompt syncs party/budget, verifies live slots, and compares suppliers", async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    // Click curated chip for 6 friends under ₹8,000
    await page
      .getByRole("button", {
        name: /Plan a birthday celebration for 6 friends in Bandra under ₹8,000/i,
      })
      .click();

    await expect(page.getByLabel("Party size")).toHaveValue("6");
    await expect(page.getByLabel("Total budget in INR")).toHaveValue("8000");

    // Verify Live Availability across generated stops
    await page.getByRole("button", { name: /Verify Live Availability/i }).click();
    await expect(page.getByText("Live Verified Pricing")).toBeVisible();

    // Open Supplier Compare drawer on Habitat Comedy
    await page.getByPlaceholder(/Search comedy, rooftop/i).fill("Habitat");
    await page.getByRole("button", { name: /^Search$/i }).click();
    await expect(page.getByText("The Habitat Saturday Comedy Showcase")).toBeVisible();

    await page
      .locator("article", { hasText: "The Habitat Saturday Comedy Showcase" })
      .getByRole("button", { name: /Compare .* supplier/i })
      .click();

    const drawer = page.getByRole("dialog", { name: "Supplier Comparison Drawer" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("Habitat Box Office Direct")).toBeVisible();
    await expect(drawer.getByText("BookMyShow")).toBeVisible();
    await expect(drawer.getByText("District")).toBeVisible();

    // Escape closes drawer cleanly
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    guards.assertClean();
  });

  test("Unified Checkout hold, confirmation receipt, Bookings history, and instant refund", async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    // Open comparison drawer on Habitat Comedy and choose lowest offer
    await page
      .locator("article", { hasText: "The Habitat Saturday Comedy Showcase" })
      .getByRole("button", { name: /Compare .* supplier/i })
      .click();

    const drawer = page.getByRole("dialog", { name: "Supplier Comparison Drawer" });
    await drawer.getByRole("button", { name: /Book via Freezme/i }).first().click();

    const checkout = page.getByRole("dialog", { name: "Unified Booking Checkout" });
    await expect(checkout).toBeVisible();

    // Reserve hold (triggers inline 401 -> Continue as Demo Consumer Aarav)
    await checkout.getByRole("button", { name: /Reserve 10:00 Hold/i }).click();
    await checkout.getByRole("button", { name: /Continue as Demo Consumer Aarav/i }).click();

    await expect(checkout.getByText(/10-Minute Inventory Hold Reserved/i)).toBeVisible();
    await checkout.getByRole("button", { name: /Confirm & Pay/i }).click();
    await expect(checkout.getByText(/Booking Confirmed & Partner Issued/i)).toBeVisible();

    const bookingCodeText = await checkout.locator("text=/FRZ-BK-\\d+/").first().innerText();
    await checkout.getByRole("link", { name: /Open My Bookings/i }).click();

    await expect(page).toHaveURL(/\/bookings/);
    await expect(page.getByText(bookingCodeText)).toBeVisible();

    // Cancel & refund the booking we just created (2-step inline confirmation)
    const bookingCard = page.locator("article", { hasText: bookingCodeText });
    await bookingCard.getByRole("button", { name: /Cancel & Request Refund/i }).click();
    await bookingCard.getByRole("button", { name: /Confirm Refund/i }).click();
    await expect(bookingCard.getByText("REFUNDED", { exact: true })).toBeVisible();

    guards.assertClean();
  });

  test("Going Solo Open Table seat claim, voting persistence, and host-authorized plan lock", async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);
    await page.goto("/", { waitUntil: "networkidle" });

    // Claim solo seat inline on Bandra Craft Coffee Open Table
    const coffeeCard = page.locator("article", {
      hasText: "Bandra Craft Coffee & Conversations Table",
    });
    await coffeeCard.getByRole("button", { name: /Claim Solo Seat/i }).click();
    await coffeeCard.getByPlaceholder("Your first name").fill("Mehek");
    await coffeeCard.getByPlaceholder(/1-line intro/i).fill("New to Bandra!");
    await coffeeCard.getByRole("button", { name: /Confirm Seat/i }).click();
    await expect(coffeeCard.getByText(/Seat claimed for Mehek/i)).toBeVisible();

    // Navigate to room and verify persistence, Solo Seat (1x) button, +2 vote
    await coffeeCard.getByRole("link", { name: /Open Room/i }).click();
    await expect(page).toHaveURL(/\/plans\/solo-coffee-bandra/);
    await expect(page.getByText("Mehek")).toBeVisible();
    await expect(page.getByRole("button", { name: /Book My Solo Seat \(1x/i }).first()).toBeVisible();

    await page.getByRole("button", { name: /\+2/i }).first().click();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/Mehek/)).toBeVisible();

    // Create a brand new Open Table via /plans and verify creator cookie can lock it
    await page.goto("/plans", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Create New Group Plan/i }).click();
    await page
      .getByRole("dialog", { name: "Create New Group Plan" })
      .locator("input[type='text']")
      .first()
      .fill("E2E Juhu Sunset Crew");
    await page.getByRole("button", { name: /Launch Shareable Voting Room/i }).click();

    await expect(page).toHaveURL(/\/plans\/e2e-juhu-sunset-crew/);
    await page.getByRole("button", { name: /Lock Winning Plan/i }).click();
    await expect(page.getByText("Status: LOCKED")).toBeVisible();

    guards.assertClean();
  });

  test("Passport Pro ₹299 upgrade, Preference Graph update, Business & Admin RBAC flows", async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    // 1. Consumer Passport Pro + Preference Graph
    await page.goto("/passport", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /1-Click Demo Consumer Login/i }).click();
    await expect(page.getByText("Aarav Mehta")).toBeVisible();

    await page.getByRole("button", { name: /Activate Passport Pro/i }).click();
    await expect(page.getByText("PRO UNLOCKED")).toBeVisible();

    await page.getByRole("button", { name: /Save Preference Graph/i }).click();
    await expect(page.getByText(/Preference Graph saved/i)).toBeVisible();

    // 2. Public Venue Lead submission + Partner Portal RBAC switch + add live slot
    await page.goto("/business", { waitUntil: "networkidle" });
    await page.getByPlaceholder("Venue / Studio / Organizer Name").fill("E2E Bandra Vinyl Lounge");
    await page.getByPlaceholder("Your Name & Role").fill("Kabir Founder");
    await page.getByPlaceholder("Business email").fill("kabir-e2e@vinyl.in");
    await page.getByRole("button", { name: /Submit Venue Partnership Inquiry/i }).click();
    await expect(page.getByText(/Application received for E2E Bandra Vinyl Lounge/i)).toBeVisible();

    await page.getByRole("button", { name: /Switch to Rhea/i }).first().click();
    await expect(page.getByText("Direct Merchant Inventory")).toBeVisible();

    await page.getByRole("button", { name: /Add Live Slot/i }).click();
    await page.getByRole("button", { name: /Add Direct Live Slot/i }).click();
    await expect(page.getByText(/Added live slot/i)).toBeVisible();

    // 3. Admin Console RBAC switch + telemetry visibility
    await page.goto("/admin", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Demo Admin Login/i }).first().click();
    await expect(page.getByText("MarketplacePartner Adapters (4)")).toBeVisible();
    await expect(page.getByText(/Analytics Funnel Telemetry/i)).toBeVisible();

    guards.assertClean();
  });

  test("SEO sitemap, robots, PWA manifest, canonical Experience & Mumbai Guide pages, OG previews & Safety Charter", async ({
    page,
    request,
  }) => {
    const guards = attachRuntimeGuards(page);

    const [robotsRes, sitemapRes, manifestRes] = await Promise.all([
      request.get("/robots.txt"),
      request.get("/sitemap.xml"),
      request.get("/manifest.webmanifest"),
    ]);
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain("Sitemap:");
    expect(robotsTxt).toContain("/admin");

    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain("/mumbai");
    expect(sitemapXml).toContain("/itineraries");
    expect(sitemapXml).toContain("/itineraries/saturday-bandra-date-night-under-5000");
    expect(sitemapXml).toContain("/compare-fees");
    expect(sitemapXml).toContain("/experiences/habitat-comedy-underground");
    expect(sitemapXml).toContain("/mumbai/date-night");
    expect(sitemapXml).toContain("/mumbai/bandra-date-night");
    expect(sitemapXml).toContain("/mumbai/under-1000");
    expect(sitemapXml).toContain("/plans/solo-coffee-bandra");

    const indexNowRes = await request.get("/freezme-mumbai-2026-indexnow-v1.txt");
    expect(indexNowRes.status()).toBe(200);
    expect((await indexNowRes.text()).trim()).toBe("freezme-mumbai-2026-indexnow-v1");

    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as { name?: string };
    expect(manifestJson.name).toContain("Freezme");

    // Mumbai directory & Live Convenience Fee Index
    await page.goto("/mumbai", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Next Experience in Mumbai/i })).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    await page.goto("/compare-fees", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Mumbai Convenience Fee & Price Comparison Index/i })
    ).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    // Canonical experience page + FAQPage JSON-LD + dynamic OG image + WhatsApp share
    await page.goto("/experiences/habitat-comedy-underground", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { level: 1, name: /The Habitat Saturday Comedy Showcase/i })
    ).toBeVisible();
    await expect(page.getByText("Compare Live Slots, Offers & Fees")).toBeVisible();
    await expect(page.getByRole("link", { name: /Share on WhatsApp/i })).toBeVisible();
    const expCanonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(expCanonical).toContain("/experiences/habitat-comedy-underground");
    const jsonLdCount = await page.locator('script[type="application/ld+json"]').count();
    expect(jsonLdCount).toBeGreaterThanOrEqual(3);
    const expOgImg = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(expOgImg).toContain("opengraph-image");
    const expOgRes = await request.get("/experiences/habitat-comedy-underground/opengraph-image");
    expect(expOgRes.status()).toBe(200);
    expect(expOgRes.headers()["content-type"]).toContain("image/png");
    await assertNoOverflowAndImagesLoaded(page);

    // Mumbai Guide pages
    await page.goto("/mumbai/date-night", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Best Date Night Experiences/i })
    ).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    await page.goto("/mumbai/solo-meetups", { waitUntil: "networkidle" });
    await expect(page.getByText(/Verified Public Venue/i).first()).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    // Passwordless Email OTP modal UI check (requests code cleanly)
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Sign In/i }).first().click();
    const authDialog = page.getByRole("dialog", { name: /Enter Mumbai Experience OS/i });
    await authDialog.getByRole("button", { name: /Email Code/i }).click();
    await authDialog.getByPlaceholder("you@domain.com").fill("e2e-otp@freezme.in");
    await authDialog.getByRole("button", { name: /Send 6-Digit Email Code/i }).click();
    await expect(authDialog.getByPlaceholder("123456")).toBeVisible();
    await authDialog.getByRole("button", { name: "Close sign in dialog" }).click();

    // Crawlable Itinerary Hub & Canonical Itinerary Page + TouristTrip JSON-LD + OG card
    await page.goto("/itineraries", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Ready-to-Book Mumbai Weekend Itineraries/i })
    ).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    await page.goto("/itineraries/saturday-bandra-date-night-under-5000", {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByRole("heading", { level: 1, name: /Saturday Date Plan/i })
    ).toBeVisible();
    const itinOgRes = await request.get(
      "/itineraries/saturday-bandra-date-night-under-5000/opengraph-image"
    );
    expect(itinOgRes.status()).toBe(200);
    expect(itinOgRes.headers()["content-type"]).toContain("image/png");
    await assertNoOverflowAndImagesLoaded(page);

    // Dynamic WhatsApp/OG metadata + Safety Charter on Open Social Table
    await page.goto("/plans/solo-coffee-bandra", { waitUntil: "networkidle" });
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
    expect(ogTitle).toContain("Bandra Craft Coffee");
    const planOgRes = await request.get("/plans/solo-coffee-bandra/opengraph-image");
    expect(planOgRes.status()).toBe(200);
    expect(planOgRes.headers()["content-type"]).toContain("image/png");
    await expect(page.getByText(/Freezme Social Safety Charter/i)).toBeVisible();
    await assertNoOverflowAndImagesLoaded(page);

    guards.assertClean();
  });
});
