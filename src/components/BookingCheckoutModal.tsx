"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  X,
  Timer,
  CheckCircle2,
  CreditCard,
  Award,
  Ticket,
  Loader2,
  UserCheck,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  formatInr,
  type BookingRecord,
  type ComparedOffer,
  type ExperienceSummary,
} from "@/lib/client-types";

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
  const { user, loginWithDemo, refreshUser } = useAuth();
  const [quantity, setQuantity] = useState(defaultQuantity);
  const [couponCode, setCouponCode] = useState("");
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [guestNotes, setGuestNotes] = useState("");
  const [gateway, setGateway] = useState<"RAZORPAY_SIM" | "CASHFREE_SIM">("RAZORPAY_SIM");
  const [liveGatewayMode, setLiveGatewayMode] = useState<"dodo-live" | "razorpay-live" | "sandbox-sim">("sandbox-sim");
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

  // Sync quantity when offer changes
  const maxUnits = offer ? Math.max(1, Math.min(12, offer.availableUnits)) : 10;
  const clampedQuantity = Math.min(Math.max(1, quantity), maxUnits);

  // Close on Escape and inspect live payment gateway status
  useEffect(() => {
    if (!offer || !experience) return;
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { paymentGateway?: "dodo-live" | "razorpay-live" | "sandbox-sim" } | null) => {
        if (active && d?.paymentGateway) setLiveGatewayMode(d.paymentGateway);
      })
      .catch(() => undefined);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [offer, experience, onClose]);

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
  const estimatedCoupon =
    couponCode.trim().toUpperCase() === "FREEZME200" && subtotalPreview >= 999
      ? 200
      : couponCode.trim().toUpperCase() === "MUMBAI15" && subtotalPreview >= 1500
        ? Math.min(500, Math.round(subtotalPreview * 0.15))
        : 0;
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

  async function handleDemoConsumerAndProceed() {
    setAuthSwitching(true);
    setError(null);
    try {
      const loggedIn = await loginWithDemo("CONSUMER");
      if (!loggedIn) {
        setError("Could not sign in as Demo Consumer Aarav.");
        return;
      }
      setNeedsAuth(false);
      const freshKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `frz-${Date.now()}`;
      setIdempotencyKey(freshKey);
      await initiateHold(freshKey, true);
    } finally {
      setAuthSwitching(false);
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

  async function handleConfirmPayment() {
    if (!booking) return;
    setError(null);
    setSubmitting(true);
    try {
      if (liveGatewayMode === "dodo-live") {
        const res = await fetch("/api/payments/dodo/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "BOOKING", bookingId: booking.id }),
        });
        const data = (await res.json()) as {
          checkoutUrl?: string;
          zeroPayConfirmed?: boolean;
          booking?: BookingRecord;
          earnedPoints?: number;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Could not start Dodo Payments checkout.");
          return;
        }
        if (data.zeroPayConfirmed && data.booking) {
          setBooking(data.booking);
          setEarnedPoints(data.earnedPoints ?? 0);
          await refreshUser();
          onConfirmed?.(data.booking);
          return;
        }
        if (data.checkoutUrl) {
          window.location.assign(data.checkoutUrl);
          return;
        }
      }

      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway }),
      });
      const data = (await res.json()) as {
        booking?: BookingRecord;
        earnedPoints?: number;
        error?: string;
      };

      if (!res.ok || !data.booking) {
        setError(data.error || "Payment confirmation failed.");
        return;
      }

      setBooking(data.booking);
      setEarnedPoints(data.earnedPoints ?? 0);
      await refreshUser();
      onConfirmed?.(data.booking);
    } catch {
      setError("Network error during payment capture.");
    } finally {
      setSubmitting(false);
    }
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
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
        {/* Top Bar */}
        <div className="flex shrink-0 items-start justify-between border-b border-[#E5DDD0] bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Unified Booking Orchestration · {offer.supplierDisplayName}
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
            onClick={onClose}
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
                      Booking Confirmed &amp; Partner Issued
                    </p>
                    <h3 className="font-serif-display mt-1 text-2xl text-[#141312]">
                      You&apos;re locked in for {experience.neighborhood}!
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
                    Partner Reference
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#D94E28]">
                    {booking.partnerBookingRef || "DIRECT-CONFIRMED"}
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
                    Freezme Passport Earned
                  </span>
                  <p className="font-mono-data text-base font-semibold text-[#C98A2C]">
                    +{earnedPoints || Math.max(25, Math.round(booking.totalPaidInr * 0.05))} pts
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Link
                  href="/bookings"
                  onClick={onClose}
                  className="border border-[#141312] bg-white px-4 py-2.5 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
                >
                  Open My Bookings &amp; Refunds →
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
                      10-Minute Inventory Hold Reserved ({booking.freezmeBookingCode})
                    </p>
                    <p className="text-[11px] opacity-80">
                      {booking.quantity} units locked atomically · Idempotent checkout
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
                  <span>Convenience Fee</span>
                  <span className="font-mono-data text-[#141312]">
                    {formatInr(booking.convenienceFeeInr)}
                  </span>
                </div>
                {booking.discountInr > 0 && (
                  <div className="flex justify-between text-[#236B4E]">
                    <span>Partner Offer &amp; Coupon Savings</span>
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
              </div>

              {/* Gateway Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#141312]">
                  {liveGatewayMode === "dodo-live"
                    ? "Live Payment Checkout (Dodo Payments)"
                    : "Payment Gateway (Sandbox)"}
                </label>
                {liveGatewayMode === "dodo-live" ? (
                  <div className="flex items-center justify-between gap-3 border border-[#236B4E] bg-white p-3.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="h-4 w-4 text-[#236B4E]" />
                      <div>
                        <div className="font-semibold text-[#141312]">
                          Dodo Payments Hosted Checkout
                        </div>
                        <div className="font-mono-data text-[10px] text-[#5A544C]">
                          Live UPI · Cards · Verified Webhook
                        </div>
                      </div>
                    </div>
                    <span className="bg-[#E6F4EE] px-2 py-0.5 font-mono-data text-[10px] font-bold text-[#236B4E]">
                      LIVE
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setGateway("RAZORPAY_SIM")}
                      className={`flex items-center gap-2.5 border p-3 text-left text-xs transition ${
                        gateway === "RAZORPAY_SIM"
                          ? "border-[#D94E28] bg-white font-semibold text-[#141312]"
                          : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C]"
                      }`}
                    >
                      <CreditCard className="h-4 w-4 text-[#D94E28]" />
                      <div>
                        <div>Razorpay Sandbox</div>
                        <div className="font-mono-data text-[10px] text-[#5A544C]">UPI · Cards</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGateway("CASHFREE_SIM")}
                      className={`flex items-center gap-2.5 border p-3 text-left text-xs transition ${
                        gateway === "CASHFREE_SIM"
                          ? "border-[#D94E28] bg-white font-semibold text-[#141312]"
                          : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C]"
                      }`}
                    >
                      <CreditCard className="h-4 w-4 text-[#1A2130]" />
                      <div>
                        <div>Cashfree Sandbox</div>
                        <div className="font-mono-data text-[10px] text-[#5A544C]">
                          Netbanking · Wallets
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <div className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]">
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
                {liveGatewayMode === "dodo-live" && booking.totalPaidInr > 0
                  ? `Pay ${formatInr(booking.totalPaidInr)} via Dodo Checkout →`
                  : `Confirm & Pay ${formatInr(booking.totalPaidInr)}`}
              </button>
            </div>
          ) : (
            /* STAGE 1: CONFIGURE QUANTITY, COUPON & PASSPORT POINTS */
            <div className="space-y-4">
              {/* Quantity */}
              <div className="flex items-center justify-between border border-[#E5DDD0] bg-white px-4 py-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#141312]">
                    Party Size / Tickets
                  </p>
                  <p className="font-mono-data text-[11px] text-[#5A544C]">
                    {offer.availableUnits} remaining on {offer.supplierDisplayName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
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
                    onClick={() => setQuantity((q) => Math.min(maxUnits, q + 1))}
                    className="h-8 w-8 border border-[#E5DDD0] bg-[#FAF7F2] font-mono-data text-sm font-semibold hover:border-[#141312]"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Coupon Input */}
              <div className="border border-[#E5DDD0] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141312]">
                    <Ticket className="h-3.5 w-3.5 text-[#D94E28]" />
                    Apply Coupon
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCouponCode("FREEZME200")}
                      className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold hover:border-[#D94E28]"
                    >
                      FREEZME200
                    </button>
                    <button
                      type="button"
                      onClick={() => setCouponCode("MUMBAI15")}
                      className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold hover:border-[#D94E28]"
                    >
                      MUMBAI15
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Enter FREEZME200 or MUMBAI15"
                  className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs uppercase text-[#141312]"
                />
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
                    Convenience Fee{" "}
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
                    <span>Partner &amp; Coupon Savings</span>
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
                  <span>Estimated Total</span>
                  <span className="font-mono-data">{formatInr(estimatedTotal)}</span>
                </div>
              </div>

              {/* Inline 401 Passwordless Email OTP + Sandbox Demo Login */}
              {needsAuth && (
                <div className="border border-[#D94E28] bg-[#FFFDF9] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#141312]">
                    Instant 1-step email verification (no password needed) to lock your 10:00 hold:
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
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

                  {liveGatewayMode === "sandbox-sim" && (
                    <button
                      type="button"
                      disabled={authSwitching}
                      onClick={() => void handleDemoConsumerAndProceed()}
                      className="flex w-full items-center justify-center gap-2 bg-[#1A2130] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
                    >
                      {authSwitching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5 text-[#C98A2C]" />
                      )}
                      Continue as Demo Consumer Aarav (Instant Lock)
                    </button>
                  )}
                </div>
              )}

              {error && (
                <div className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]">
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
              Reserve 10:00 Hold · {formatInr(estimatedTotal)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
