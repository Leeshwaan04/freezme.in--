import { isDodoLiveConfigured } from "@/lib/payments/dodo";
import { isRazorpayLiveConfigured } from "@/lib/payments/razorpay";

export function isDemoModeEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.FREEZME_ENABLE_DEMO_MODE === "true";
}

export function isSandboxPaymentAllowed(): boolean {
  if (isDodoLiveConfigured() || isRazorpayLiveConfigured()) {
    return false;
  }
  return isDemoModeEnabled();
}
