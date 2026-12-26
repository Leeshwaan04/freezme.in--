import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const ALLOWED_EVENTS = [
  "CONCIERGE_GENERATED",
  "COMPARE_OPENED",
  "CHECKOUT_HOLD_RESERVED",
  "PAYMENT_CONFIRMED",
  "OPEN_TABLE_JOINED",
  "PASSPORT_PRO_UPGRADED",
  "SEO_GUIDE_CONCIERGE_CLICK",
  "OUTBOUND_BOOKING_CLICK",
] as const;

const analyticsSchema = z.object({
  eventName: z.enum(ALLOWED_EVENTS),
  path: z.string().max(180).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "analytics", limit: 60, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = analyticsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid analytics event." }, { status: 400 });
    }

    const user = await getCurrentUser();
    await recordAnalyticsEvent({
      eventName: parsed.data.eventName,
      path: parsed.data.path,
      userId: user?.id,
      meta: parsed.data.meta,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
