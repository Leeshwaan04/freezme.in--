import crypto from "crypto";
import { isE2ETestMode } from "@/lib/security/mode";

function getOtpSecret(): string {
  return process.env.FREEZME_SESSION_SECRET || "freezme-local-dev-secret-change-in-production";
}

export const E2E_FIXED_OTP = "424242";

export function generateSixDigitOtp(): string {
  if (isE2ETestMode()) return E2E_FIXED_OTP;
  return String(crypto.randomInt(100000, 1000000));
}

export function hashEmailOtp(email: string, code: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${email.toLowerCase().trim()}:${code.trim()}`)
    .digest("hex");
}

export function verifyEmailOtpHash(email: string, code: string, storedHash: string): boolean {
  const computed = Buffer.from(hashEmailOtp(email, code), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}
