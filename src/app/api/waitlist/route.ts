import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { listedExperienceWhere } from "@/lib/partners/listed";

const waitlistSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  preferredNeighborhood: z.string().max(60).optional(),
  primaryMood: z.string().max(60).optional(),
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "waitlist", limit: 15, windowMs: 15 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid name and email." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const cleanName = parsed.data.name.trim();
    const neighborhood = parsed.data.preferredNeighborhood ?? "Bandra West";
    const mood = parsed.data.primaryMood ?? "date-night";

    const lead = await prisma.earlyAccessLead.upsert({
      where: { email },
      update: {
        name: cleanName,
        preferredNeighborhood: neighborhood,
        primaryMood: mood,
      },
      create: {
        email,
        name: cleanName,
        preferredNeighborhood: neighborhood,
        primaryMood: mood,
      },
    });

    const [totalLeads, topExperiences] = await Promise.all([
      prisma.earlyAccessLead.count(),
      prisma.experienceCatalog.findMany({
        where: {
          city: "Mumbai",
          OR: [{ neighborhood }, { moodTags: { has: mood } }],
          AND: [listedExperienceWhere()],
        },
        orderBy: [{ rating: "desc" }],
        take: 3,
      }),
    ]);

    void recordAnalyticsEvent({
      eventName: "WAITLIST_LEAD_CAPTURED",
      path: "/api/waitlist",
      meta: { neighborhood, mood },
    });

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
    const picksHtml = topExperiences
      .map(
        (exp) =>
          `<li style="margin:6px 0;"><a href="${siteUrl}/experiences/${exp.slug}" style="color:#D94E28;font-weight:600;">${escapeHtml(
            exp.title
          )}</a> — ${escapeHtml(exp.neighborhood)} (from ₹${exp.indicativePriceInr.toLocaleString(
            "en-IN"
          )}/pp)</li>`
      )
      .join("");

    // Awaited so the page only says "check your inbox" when an email really went out.
    const delivery = await sendTransactionalEmail({
      to: email,
      subject: `Your ₹200 Freezme Mumbai Code (FREEZME200) + ${neighborhood} Picks`,
      html: `<div style="font-family:sans-serif;max-width:540px;padding:16px;color:#141312;">
        <p style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#D94E28;"><strong>FREEZME MUMBAI · WEEKEND DISPATCH</strong></p>
        <h2 style="margin:8px 0;">Hi ${escapeHtml(cleanName)}, here is ₹200 off your next Mumbai outing!</h2>
        <p style="font-size:14px;color:#5A544C;">Apply coupon code <strong>FREEZME200</strong> on any booking ₹999+ (or <strong>MUMBAI15</strong> for 15% off ₹1,500+) at checkout.</p>
        ${picksHtml ? `<p style="font-size:14px;margin-top:14px;"><strong>Top live picks near ${escapeHtml(neighborhood)}:</strong></p><ul>${picksHtml}</ul>` : ""}
        <p style="font-size:13px;color:#5A544C;margin-top:14px;">Explore all curated plans: <a href="${siteUrl}/mumbai">${siteUrl}/mumbai</a></p>
      </div>`,
    });

    return NextResponse.json({ lead, totalLeads, emailed: delivery.sent }, { status: 201 });
  } catch (error) {
    console.error("Waitlist failed:", error);
    return NextResponse.json({ error: "Failed to register early access." }, { status: 500 });
  }
}
