import { NextResponse } from "next/server";
import { isE2ETestMode } from "@/lib/security/mode";

interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  freezmeRateLimitStore?: Map<string, Bucket>;
};

const store =
  globalForRateLimit.freezmeRateLimitStore ??
  (globalForRateLimit.freezmeRateLimitStore = new Map<string, Bucket>());

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function checkRateLimit(params: {
  req: Request;
  routeKey: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  // Allow automated test runners to test rate limiting explicitly via header or run normally
  // Automated browser tests sign in many times from one IP; the relaxer only works in test mode.
  if (isE2ETestMode() && process.env.FREEZME_E2E_RELAX_RATE_LIMITS === "true") {
    return { allowed: true, remaining: params.limit, retryAfterSeconds: 1 };
  }
  const ip = getClientIp(params.req);
  const key = `${params.routeKey}:${ip}`;
  const now = Date.now();

  const existing = store.get(key);
  if (!existing || now >= existing.resetAt) {
    store.set(key, { count: 1, resetAt: now + params.windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSeconds: Math.ceil(params.windowMs / 1000),
    };
  }

  existing.count += 1;
  if (existing.count > params.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function rateLimitExceededResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Too many requests. Please slow down and try again shortly." },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}
