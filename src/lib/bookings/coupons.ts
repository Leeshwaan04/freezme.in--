import { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface CouponEvaluation {
  ok: boolean;
  code: string;
  discountInr: number;
  title?: string;
  error?: string;
}

/**
 * Server-side coupon rules (single source of truth for checkout preview and the real charge):
 * must exist, be active and unexpired, meet the minimum spend, and be used at most once per account
 * (a live unpaid hold or a confirmed booking both count as a use).
 */
export async function evaluateCoupon(params: {
  code: string;
  subtotalInr: number;
  userId?: string | null;
}): Promise<CouponEvaluation> {
  const code = params.code.trim().toUpperCase();
  const fail = (error: string): CouponEvaluation => ({ ok: false, code, discountInr: 0, error });

  if (!code) return fail("Enter a coupon code.");

  const coupon = await prisma.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive || coupon.expiresAt <= new Date()) {
    return fail(`Coupon ${code} isn't valid or has expired.`);
  }
  if (params.subtotalInr < coupon.minSpendInr) {
    return fail(`${code} needs a minimum spend of ₹${coupon.minSpendInr.toLocaleString("en-IN")}.`);
  }

  if (params.userId) {
    const used = await prisma.booking.count({
      where: {
        userId: params.userId,
        couponCode: code,
        OR: [
          { status: BookingStatus.CONFIRMED },
          { status: BookingStatus.HOLD_RESERVED, holdExpiresAt: { gt: new Date() } },
        ],
      },
    });
    if (used > 0) return fail(`You've already used ${code}.`);
  }

  const raw =
    coupon.discountType === "PERCENT"
      ? Math.round((params.subtotalInr * coupon.discountValue) / 100)
      : coupon.discountValue;
  const discountInr = Math.min(coupon.maxDiscountInr, raw);
  return { ok: true, code, discountInr, title: coupon.title };
}
