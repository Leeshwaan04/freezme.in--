"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  X,
  Timer,
  CheckCircle2,
  CreditCard,
  Award,
  Ticket,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { payForBooking } from "@/lib/client-payments";
import {
  formatInr,
  type BookingRecord,
  type ComparedOffer,
  type ExperienceSummary,
} from "@/lib/client-types";

/** Frees an unpaid hold right away so its seats go back on sale. */
function releaseUnpaidHold(booking: BookingRecord | null) {
  if (booking && booking.status === "HOLD_RESERVED") {
    void fetch(`/api/bookings/${encodeURIComponent(booking.id)}/release`, {
      method: "POST",
      keepalive: true,
    });
  }
}

interface BookingCheckoutModalProps {
  offer: ComparedOffer | null;
  experience: ExperienceSummary | null;
  defaultQuantity?: number;
  onClose: () => void;
  onConfirmed?: (booking: BookingRecord) => void;
}

export function BookingCheckoutModal({
  offer,
  experience,
  defaultQuantity = 2,
  onClose,
  onConfirmed,
}: BookingCheckoutModalProps) {
  const { user, refreshUser } = useAuth();
  const [quantity, setQuantity] = useState(defaultQuantity);
  const [couponCode, setCouponCode] = useState("");
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [guestNotes, setGuestNotes] = useState("");
  const [couponResult, setCouponResult] = useState<{ ok: boolean; discountInr: number; error?: string } | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `frz-${Date.now()}`
  );

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [earnedPoints, setEarnedPoints] = useState<number>(0);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authSwitching, setAuthSwitching] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(600);
  const bookingRef = useRef<BookingRecord | null>(null);
  const authBoxRef = useRef<HTMLDivElement | null>(null);
  const otpEmailRef = useRef<HTMLInputElement | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);

  // Seat count never exceeds what the slot has left (the parent remounts the modal per checkout)
  const maxUnits = offer ? Math.max(1, Math.min(12, offer.availableUnits)) : 10;
  const clampedQuantity = Math.min(Math.max(1, quantity), maxUnits);

  // Close on Escape (releases any unpaid hold)
  useEffect(() => {
    if (!offer || !experience) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        releaseUnpaidHold(bookingRef.current);
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [offer, experience, onClose]);

  useEffect(() => {
    bookingRef.current = booking;
  }, [booking]);

  // The email step and errors render below the price breakdown; on a phone that is off-screen,
  // so bring them into view the moment they appear.
  useEffect(() => {
    if (!needsAuth) return;
    authBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    otpEmailRef.current?.focus({ preventScroll: true });
  }, [needsAuth]);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  // Live countdown timer when booking hold is active
  useEffect(() => {
    if (!booking || booking.status !== "HOLD_RESERVED") return;

    function updateCountdown() {
      const diffMs = new Date(booking!.holdExpiresAt).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(diffMs / 1000)));
    }

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [booking]);

  const maxRedeemable = useMemo(() => {
    if (!offer || !user) return 0;
    const subtotal = offer.basePriceInr * clampedQuantity;
    return Math.min(user.passportBalance, Math.floor(subtotal * 0.3));
  }, [offer, user, clampedQuantity]);

  const effectiveRedeem = Math.min(redeemPoints, maxRedeemable);

  if (!offer || !experience) return null;

  const isPro = Boolean(user?.passportProActive);
  const subtotalPreview = offer.basePriceInr * clampedQuantity;
  const rawFeePreview = offer.convenienceFeeInr * clampedQuantity;
  const feePreview = isPro ? 0 : rawFeePreview;
  const partnerDiscountPreview = offer.discountInr * clampedQuantity;
  const estimatedCoupon = couponResult?.ok ? couponResult.discountInr : 0;
  const estimatedTotal = Math.max(
    0,
    subtotalPreview + feePreview - partnerDiscountPreview - estimatedCoupon - effectiveRedeem
  );

  async function initiateHold(retryKey?: string, bypassUserGuard = false) {
    if (!offer) return;
    if (!user && !bypassUserGuard) {
      setNeedsAuth(true);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const key = retryKey ?? idempotencyKey;
      const res = await fetch("/api/bookings/initiate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          idempotencyKey: key,
          slotId: offer.slotId,
          quantity: clampedQuantity,
          couponCode: couponCode.trim() || undefined,
          redeemPassportPoints: effectiveRedeem,
          guestNotes: guestNotes.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        booking?: BookingRecord;
        idempotentReplay?: boolean;
        error?: string;
      };

      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }

      if (!res.ok || !data.booking) {
        setError(data.error || "Unable to reserve inventory hold.");
        return;
      }

      setNeedsAuth(false);
      setBooking(data.booking);
    } catch {
      setError("Network error while locking hold.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendOtpInCheckout() {
    if (!otpEmail.trim()) return;
    setAuthSwitching(true);
    setError(null);
    setOtpMessage(null);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: otpEmail.trim() }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(json.error || "Could not send 6-digit code.");
        return;
      }
      setOtpSent(true);
      setOtpMessage(json.message || `6-digit code emailed to ${otpEmail.trim()}.`);
    } catch {
      setError("Network error requesting email code.");
    } finally {
      setAuthSwitching(false);
    }
  }

  async function handleVerifyOtpAndProceed() {
    if (!otpEmail.trim() || otpCode.length !== 6) return;
    setAuthSwitching(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: otpEmail.trim(), code: otpCode }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Invalid or expired verification code.");
        return;
      }
      await refreshUser();
      setNeedsAuth(false);
      const freshKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `frz-${Date.now()}`;
      setIdempotencyKey(freshKey);
      await initiateHold(freshKey, true);
    } catch {
      setError("Network error verifying email code.");
    } finally {
      setAuthSwitching(false);
    }
  }

  async function applyCoupon() {
    const code = couponCode.trim();
    if (!code) {
      setCouponResult(null);
      return;
    }
    setCouponChecking(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotalInr: subtotalPreview }),
      });
      const data = (await res.json()) as { ok?: boolean; discountInr?: number; error?: string };
      setCouponResult({ ok: Boolean(data.ok), discountInr: data.discountInr ?? 0, error: data.error });
    } catch {
      setCouponResult({ ok: false, discountInr: 0, error: "Couldn't check that coupon. Try again." });
    } finally {
      setCouponChecking(false);
    }
  }

  async function handleConfirmPayment() {
    if (!booking) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await payForBooking(booking.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.redirected) return; // browser is navigating to the hosted payment page
      setBooking(result.booking);
      setEarnedPoints(result.earnedPoints);
      await refreshUser();
      onConfirmed?.(result.booking);
    } finally {
      setSubmitting(false);
    }
  }

  /** Closing checkout frees an unpaid hold immediately so the seats go back on sale. */
  function handleClose() {
    releaseUnpaidHold(booking);
    onClose();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141312]/65 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Unified Booking Checkout"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="relative flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
        {/* Top Bar */}
        <div className="flex shrink-0 items-start justify-between border-b border-[#E5DDD0] bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Secure checkout · {offer.supplierDisplayName}
            </p>
            <h2 className="font-serif-display mt-0.5 text-2xl sm:text-3xl text-[#141312]">
              {experience.title}
            </h2>
            <p className="font-mono-data text-xs text-[#5A544C]">
              {offer.slotLabel} · {experience.neighborhood}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="border border-[#E5DDD0] p-2 text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
            aria-label="Close checkout modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* STAGE 3: CONFIRMED RECEIPT */}
          {booking && booking.status === "CONFIRMED" ? (
            <div className="space-y-5">
              <div className="border border-[#236B4E]/40 bg-[#E6F4EE] p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#236B4E]" />
                  <div>
                    <p className="font-mono-data text-xs font-semibold uppercase tracking-wider text-[#236B4E]">
                      Booking confirmed
                    </p>
                    <h3 className="font-serif-display mt-1 text-2xl text-[#141312]">
                      You&apos;re booked: {offer.slotLabel}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[#E5DDD0] bg-white p-4">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#5A544C]">
                    Freezme Booking ID
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#141312]">
                    {booking.freezmeBookingCode}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#5A544C]">
                    Venue confirmation
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#D94E28]">
                    {booking.partnerBookingRef || booking.freezmeBookingCode}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#5A544C]">
                    Total Paid ({booking.quantity} guests)
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#141312]">
                    {formatInr(booking.totalPaidInr)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#5A544C]">
                    Passport points earned
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#C98A2C]">
                    +{earnedPoints || Math.max(25, Math.round(booking.totalPaidInr * 0.05))} pts
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#5A544C]">
                Show your booking code at check-in. We&apos;ve emailed your confirmation, and the venue has been notified. All bookings are final sale.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Link
                  href="/bookings"
                  onClick={onClose}
                  className="border border-[#141312] bg-white px-4 py-2.5 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
                >
                  View my bookings →
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-[#D94E28] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
                >
                  Done
                </button>
              </div>
            </div>
          ) : booking && booking.status === "HOLD_RESERVED" ? (
            /* STAGE 2: HOLD RESERVED — 10:00 TIMER & PAYMENT CAPTURE */
            <div className="space-y-5">
              {/* Countdown Banner */}
              <div
                className={`flex items-center justify-between border px-4 py-3 ${
                  secondsLeft <= 120
                    ? "border-[#D94E28] bg-[#D94E28]/10"
                    : "border-[#1A2130] bg-[#1A2130] text-[#FAF7F2]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Timer
                    className={`h-5 w-5 ${
                      secondsLeft <= 120 ? "text-[#D94E28]" : "text-[#C98A2C]"
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold">
                      Your seats are held for 10 minutes ({booking.freezmeBookingCode})
                    </p>
                    <p className="text-[11px] opacity-80">
                      {booking.quantity} {booking.quantity === 1 ? "seat" : "seats"} reserved while you pay
                    </p>
                  </div>
                </div>
                <span className="font-mono-data text-xl font-semibold">
                  {mm}:{ss}
                </span>
              </div>

              {/* Verified Breakdown */}
              <div className="border border-[#E5DDD0] bg-white p-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#5A544C]">
                  <span>
                    Base ({booking.quantity} × {formatInr(booking.unitPriceInr)})
                  </span>
                  <span className="font-mono-data text-[#141312]">
                    {formatInr(booking.unitPriceInr * booking.quantity)}
                  </span>
                </div>
                <div className="flex justify-between text-[#5A544C]">
                  <span>Convenience fee</span>
                  <span className="font-mono-data text-[#141312]">
                    {formatInr(booking.convenienceFeeInr)}
                  </span>
                </div>
                {booking.discountInr > 0 && (
                  <div className="flex justify-between text-[#236B4E]">
                    <span>Offer &amp; coupon savings</span>
                    <span className="font-mono-data">−{formatInr(booking.discountInr)}</span>
                  </div>
                )}
                {booking.passportDiscountInr > 0 && (
                  <div className="flex justify-between text-[#C98A2C]">
                    <span>
                      Passport Points Redeemed ({booking.passportPointsRedeemed} pts)
                    </span>
                    <span className="font-mono-data">−{formatInr(booking.passportDiscountInr)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E5DDD0] pt-2.5 text-base font-bold text-[#141312]">
                  <span>Total Payable</span>
                  <span className="font-mono-data">{formatInr(booking.totalPaidInr)}</span>
                </div>
                <p className="text-right text-[11px] text-[#5A544C]">Includes GST and all fees. Nothing is added at payment.</p>
              </div>

              <div className="flex items-center gap-2.5 border border-[#E5DDD0] bg-white p-3.5 text-xs">
                <CreditCard className="h-4 w-4 text-[#236B4E]" />
                <div>
                  <div className="font-semibold text-[#141312]">Secure hosted payment</div>
                  <div className="font-mono-data text-[10px] text-[#5A544C]">UPI · Cards · Netbanking</div>
                </div>
              </div>

              {error && (
                <div
                  ref={errorRef}
                  role="alert"
                  className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]"
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || secondsLeft === 0}
                onClick={() => void handleConfirmPayment()}
                className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {booking.totalPaidInr > 0
                  ? `Pay ${formatInr(booking.totalPaidInr)} securely →`
                  : "Confirm booking (covered by points)"}
              </button>
              <p className="text-center text-[11px] text-[#5A544C]">
                All bookings are final sale — no refunds or cancellations. Please check date, time and guests.
                By paying you agree to our{" "}
                <Link href="/terms" target="_blank" className="underline hover:text-[#D94E28]">
                  terms
                </Link>{" "}
                and{" "}
                <Link href="/refund-policy" target="_blank" className="underline hover:text-[#D94E28]">
                  refund policy
                </Link>
                .
              </p>
            </div>
          ) : (
            /* STAGE 1: CONFIGURE QUANTITY, COUPON & PASSPORT POINTS */
            <div className="space-y-4">
              {/* Quantity */}
              <div className="flex items-center justify-between border border-[#E5DDD0] bg-white px-4 py-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#141312]">
                    Guests
                  </p>
                  <p className="font-mono-data text-[11px] text-[#5A544C]">
                    {offer.availableUnits} remaining on {offer.supplierDisplayName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((q) => Math.max(1, q - 1));
                      setCouponResult(null);
                    }}
                    className="h-8 w-8 border border-[#E5DDD0] bg-[#FAF7F2] font-mono-data text-sm font-semibold hover:border-[#141312]"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="font-mono-data w-8 text-center text-sm font-semibold">
                    {clampedQuantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((q) => Math.min(maxUnits, q + 1));
                      setCouponResult(null);
                    }}
                    className="h-8 w-8 border border-[#E5DDD0] bg-[#FAF7F2] font-mono-data text-sm font-semibold hover:border-[#141312]"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Coupon */}
              <div className="space-y-2.5 border border-[#E5DDD0] bg-white p-4">
                <label
                  htmlFor="checkout-coupon"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141312]"
                >
                  <Ticket className="h-3.5 w-3.5 text-[#D94E28]" />
                  Coupon code
                </label>
                <div className="flex gap-2">
                  <input
                    id="checkout-coupon"
                    type="text"
                    value={couponCode}
                    onChange={(e) => {
                      setCouponCode(e.target.value);
                      setCouponResult(null);
                    }}
                    placeholder="Have a code?"
                    className="font-mono-data flex-1 border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs uppercase text-[#141312]"
                  />
                  <button
                    type="button"
                    disabled={couponChecking || !couponCode.trim()}
                    onClick={() => void applyCoupon()}
                    className="border border-[#141312] bg-white px-3.5 py-2 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white disabled:opacity-50"
                  >
                    {couponChecking ? "Checking…" : "Apply"}
                  </button>
                </div>
                {couponResult && (
                  <p
                    role="status"
                    className={`text-[11px] font-medium ${couponResult.ok ? "text-[#236B4E]" : "text-[#B93D1B]"}`}
                  >
                    {couponResult.ok
                      ? `Coupon applied: −${formatInr(couponResult.discountInr)}`
                      : couponResult.error}
                  </p>
                )}
              </div>

              {/* Passport Points Redemption */}
              <div className="border border-[#E5DDD0] bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141312]">
                    <Award className="h-3.5 w-3.5 text-[#C98A2C]" />
                    Freezme Passport Points
                  </span>
                  <span className="font-mono-data text-xs text-[#C98A2C]">
                    {user ? `${user.passportBalance} pts available` : "Sign in to redeem"}
                  </span>
                </div>
                {user && maxRedeemable > 0 ? (
                  <div className="space-y-1.5">
                    <input
                      type="range"
                      min={0}
                      max={maxRedeemable}
                      step={25}
                      value={effectiveRedeem}
                      onChange={(e) => setRedeemPoints(Number(e.target.value))}
                      className="dusk-range w-full"
                      aria-label="Redeem Passport Points"
                    />
                    <div className="flex justify-between font-mono-data text-[11px] text-[#5A544C]">
                      <span>Redeem {effectiveRedeem} pts (−{formatInr(effectiveRedeem)})</span>
                      <span>Max 30% cap: {maxRedeemable} pts</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#5A544C]">
                    {user
                      ? "Available balance or 30% subtotal cap reached."
                      : "Earn 5% back on every booking across categories."}
                  </p>
                )}
              </div>

              {/* Guest Notes */}
              <div>
                <label className="block text-xs font-medium text-[#5A544C] mb-1">
                  Guest Notes (Optional)
                </label>
                <input
                  type="text"
                  value={guestNotes}
                  onChange={(e) => setGuestNotes(e.target.value)}
                  placeholder="e.g. Anniversary sea-facing table or aisle seats"
                  className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                />
              </div>

              {/* Live Price Preview */}
              <div className="border border-[#E5DDD0] bg-[#F3ECE1]/60 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#5A544C]">
                  <span>
                    Base ({clampedQuantity} × {formatInr(offer.basePriceInr)})
                  </span>
                  <span className="font-mono-data text-[#141312]">
                    {formatInr(subtotalPreview)}
                  </span>
                </div>
                <div className="flex justify-between text-[#5A544C]">
                  <span>
                    Convenience fee{" "}
                    {isPro && rawFeePreview > 0 && (
                      <span className="font-mono-data text-[10px] font-bold text-[#236B4E]">
                        (Waived · Passport Pro)
                      </span>
                    )}
                  </span>
                  <span className="font-mono-data text-[#141312]">
                    {isPro && rawFeePreview > 0 ? (
                      <>
                        <span className="line-through opacity-50 mr-1.5">
                          {formatInr(rawFeePreview)}
                        </span>
                        ₹0
                      </>
                    ) : (
                      formatInr(feePreview)
                    )}
                  </span>
                </div>
                {!isPro && rawFeePreview > 0 && (
                  <div className="flex items-center justify-between bg-[#FFFDF8] border border-[#C98A2C]/40 px-2.5 py-1.5 text-[11px]">
                    <span className="text-[#5A544C]">
                      Waive this <strong className="text-[#141312]">{formatInr(rawFeePreview)}</strong>{" "}
                      fee with Passport Pro (₹299/90d)
                    </span>
                    <Link
                      href="/passport"
                      onClick={onClose}
                      className="font-semibold text-[#D94E28] hover:underline shrink-0 ml-2"
                    >
                      Unlock →
                    </Link>
                  </div>
                )}
                {(partnerDiscountPreview > 0 || estimatedCoupon > 0) && (
                  <div className="flex justify-between text-[#236B4E]">
                    <span>Offer &amp; coupon savings</span>
                    <span className="font-mono-data">
                      −{formatInr(partnerDiscountPreview + estimatedCoupon)}
                    </span>
                  </div>
                )}
                {effectiveRedeem > 0 && (
                  <div className="flex justify-between text-[#C98A2C]">
                    <span>Passport Redemption</span>
                    <span className="font-mono-data">−{formatInr(effectiveRedeem)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E5DDD0] pt-2 text-sm font-bold text-[#141312]">
                  <span>Estimated total</span>
                  <span className="font-mono-data">{formatInr(estimatedTotal)}</span>
                </div>
                <p className="text-right text-[11px] text-[#5A544C]">Includes GST and all fees</p>
              </div>

              {/* Inline email-code sign-in */}
              {needsAuth && (
                <div ref={authBoxRef} className="border border-[#D94E28] bg-[#FFFDF9] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#141312]">
                    Verify your email to hold your seats (no password needed):
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      ref={otpEmailRef}
                      type="email"
                      value={otpEmail}
                      onChange={(e) => {
                        setOtpEmail(e.target.value);
                        if (otpSent) setOtpSent(false);
                      }}
                      placeholder="Enter your email for 6-digit code"
                      className="flex-1 border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                    />
                    <button
                      type="button"
                      disabled={authSwitching || !otpEmail.trim()}
                      onClick={() => void handleSendOtpInCheckout()}
                      className="bg-[#D94E28] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B93D1B] disabled:opacity-50"
                    >
                      {otpSent ? "Resend Code" : "Send 6-Digit Code"}
                    </button>
                  </div>

                  {otpSent && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="6-digit code"
                        className="font-mono-data tracking-[0.2em] flex-1 border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                      />
                      <button
                        type="button"
                        disabled={authSwitching || otpCode.length !== 6}
                        onClick={() => void handleVerifyOtpAndProceed()}
                        className="bg-[#236B4E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19513A] disabled:opacity-50"
                      >
                        Verify &amp; Lock Hold
                      </button>
                    </div>
                  )}

                  {otpMessage && (
                    <p className="text-[11px] font-medium text-[#236B4E]">{otpMessage}</p>
                  )}

                </div>
              )}

              {error && (
                <div
                  ref={errorRef}
                  role="alert"
                  className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]"
                >
                  {error}
                </div>
              )}

            </div>
          )}
        </div>

        {/* Sticky Footer CTA on Stage 1 / Stage 2 so mobile users never scroll past checkout action */}
        {!booking && (
          <div className="shrink-0 border-t border-[#E5DDD0] bg-white px-5 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void initiateHold()}
              className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Timer className="h-4 w-4" />
              )}
              Hold my seats · {formatInr(estimatedTotal)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
