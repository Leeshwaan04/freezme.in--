import crypto from "crypto";
import { cookies, headers } from "next/headers";

const HOST_COOKIE_NAME = "freezme_plan_host";

function getSecret(): string {
  return (
    process.env.FREEZME_SESSION_SECRET ||
    "freezme-local-dev-secret-change-in-production"
  );
}

function signPayload(payload: string): string {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
}

function parseSignedIds(rawValue: string | undefined): string[] {
  if (!rawValue) return [];
  const [payload, sig] = rawValue.split(".");
  if (!payload || !sig) return [];
  const expected = signPayload(payload);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(sig, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return [];
  return payload.split(",").filter(Boolean);
}

export async function grantPlanHostCookie(planId: string): Promise<void> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const isHttps =
    headerStore.get("x-forwarded-proto") === "https" ||
    process.env.FORCE_SECURE_COOKIES === "true";
  const existing = parseSignedIds(cookieStore.get(HOST_COOKIE_NAME)?.value);
  const merged = Array.from(new Set([...existing, planId])).slice(-20);
  const payload = merged.join(",");
  const signed = `${payload}.${signPayload(payload)}`;

  cookieStore.set(HOST_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function hasPlanHostCookie(planId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const ids = parseSignedIds(cookieStore.get(HOST_COOKIE_NAME)?.value);
  return ids.includes(planId);
}
