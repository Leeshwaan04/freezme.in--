import { isDodoLiveConfigured } from "@/lib/payments/dodo";

/**
 * Test-only seam used by the automated e2e suite (Playwright starts the app with
 * FREEZME_E2E_TEST_MODE=true). It swaps the external payment gateway and the email
 * provider for deterministic stand-ins, including a fixed sign-in code that works for
 * any email (admins included) and bookings that confirm without a real payment.
 *
 * So the flag alone is never enough: it is refused on every Vercel deployment
 * (production, preview and development) and whenever the app is talking to a
 * database that is not on this machine.
 */
const LOCAL_DATABASE_HOST = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/;

export function isE2ETestMode(): boolean {
  if (process.env.FREEZME_E2E_TEST_MODE !== "true") return false;
  if (process.env.VERCEL || process.env.VERCEL_ENV) return false;
  return LOCAL_DATABASE_HOST.test(process.env.DATABASE_URL ?? "");
}

export function isPaymentConfigured(): boolean {
  return isDodoLiveConfigured() || isE2ETestMode();
}

export type PaymentGatewayMode = "dodo-live" | "e2e-test" | "unavailable";

export function getPaymentGatewayMode(): PaymentGatewayMode {
  if (isDodoLiveConfigured()) return "dodo-live";
  if (isE2ETestMode()) return "e2e-test";
  return "unavailable";
}
