import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { evaluateCoupon } from "@/lib/bookings/coupons";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const schema = z.object({ code: z.string().min(1).max(40), subtotalInr: z.number().int().min(0).max(1_000_000) });

export async function POST(req: Request) {
  const rl = checkRateLimit({ req, routeKey: "coupon-validate", limit: 30, windowMs: 5 * 60 * 1000 });
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid coupon request." }, { status: 400 });

  const user = await getCurrentUser();
  const result = await evaluateCoupon({ ...parsed.data, userId: user?.id });
  return NextResponse.json(result, { status: result.ok ? 200 : 200 });
}
