import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const merchantLeadSchema = z.object({
  venueName: z.string().min(2).max(120),
  category: z.string().min(2).max(60),
  neighborhood: z.string().min(2).max(60),
  contactName: z.string().min(2).max(80),
  email: z.string().email(),
  phone: z.string().max(24).optional(),
  websiteOrIg: z.string().max(180).optional(),
  notes: z.string().max(500).optional(),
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
    const rl = checkRateLimit({ req, routeKey: "merchant-lead", limit: 10, windowMs: 15 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = merchantLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please complete venue name, contact name, and a valid business email." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const lead = await prisma.merchantLead.create({
      data: {
        venueName: parsed.data.venueName.trim(),
        category: parsed.data.category.trim(),
        neighborhood: parsed.data.neighborhood.trim(),
        contactName: parsed.data.contactName.trim(),
        email,
        phone: parsed.data.phone?.trim() || null,
        websiteOrIg: parsed.data.websiteOrIg?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
      },
    });

    void recordAnalyticsEvent({
      eventName: "MERCHANT_LEAD_SUBMITTED",
      path: "/business",
      meta: { category: lead.category, neighborhood: lead.neighborhood },
    });

    const adminInbox = process.env.FREEZME_ADMIN_EMAIL?.trim() || "concierge@freezme.in";
    void Promise.all([
      sendTransactionalEmail({
        to: email,
        subject: `Received: ${lead.venueName} Partner Inquiry · Freezme Mumbai`,
        html: `<p>Hi ${escapeHtml(lead.contactName)},</p><p>Thanks for listing <strong>${escapeHtml(
          lead.venueName
        )}</strong> (${escapeHtml(lead.neighborhood)}) with <strong>Freezme Mumbai</strong>.</p><p>Our partner onboarding team will reach out within 24 hours to activate zero-convenience-fee direct booking slots and T+2 settlements.</p>`,
      }),
      sendTransactionalEmail({
        to: adminInbox,
        subject: `[New B2B Venue Lead] ${lead.venueName} (${lead.neighborhood})`,
        html: `<p><strong>Venue:</strong> ${escapeHtml(lead.venueName)} (${escapeHtml(
          lead.category
        )}, ${escapeHtml(lead.neighborhood)})</p><p><strong>Contact:</strong> ${escapeHtml(
          lead.contactName
        )} · ${escapeHtml(email)} · ${escapeHtml(lead.phone || "No phone")}</p><p><strong>Link:</strong> ${escapeHtml(
          lead.websiteOrIg || "None"
        )}</p><p><strong>Notes:</strong> ${escapeHtml(lead.notes || "—")}</p>`,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      lead: { id: lead.id, venueName: lead.venueName },
      message: `Application received for ${lead.venueName}! Check ${email} for confirmation.`,
    }, { status: 201 });
  } catch (error) {
    console.error("Merchant lead submission failed:", error);
    return NextResponse.json({ error: "Failed to submit venue application." }, { status: 500 });
  }
}
