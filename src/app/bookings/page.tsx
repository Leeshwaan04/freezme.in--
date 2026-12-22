"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Ticket,
  CheckCircle2,
  RotateCcw,
  Timer,
  UserCheck,
  Loader2,
  CreditCard,
  Compass,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatInr, type BookingRecord } from "@/lib/client-types";

const STATUS_FILTERS = ["ALL", "CONFIRMED", "HOLD_RESERVED", "REFUNDED", "EXPIRED"] as const;

export default function BookingsPage() {
  const { user, loginWithDemo, refreshUser, openAuthModal } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const [actionId, setActionId] = useState<string | null>(null);
  const [cancelReasonById, setCancelReasonById] = useState<Record<string, string>>({});
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [dodoNotice, setDodoNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      const data = (await res.json()) as {
        bookings?: BookingRecord[];
        authenticated?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Failed to load bookings.");
        return;
      }
      setAuthenticated(Boolean(data.authenticated));
      setBookings(data.bookings ?? []);
    } catch {
      setError("Network error loading booking history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function syncBookings() {
      try {
        const res = await fetch("/api/bookings", { cache: "no-store" });
        const data = (await res.json()) as {
          bookings?: BookingRecord[];
          authenticated?: boolean;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Failed to load bookings.");
          return;
        }
        setAuthenticated(Boolean(data.authenticated));
        setBookings(data.bookings ?? []);
      } catch {
        if (active) setError("Network error loading booking history.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void syncBookings();
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Verify returning Dodo Payments redirect (?payment_id=pay_...)
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const paymentId = sp.get("payment_id");
    const sessionId = sp.get("session_id");
    if (!paymentId && !sessionId) return;

    let active = true;
    async function verifyReturn() {
      try {
        const res = await fetch("/api/payments/dodo/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: paymentId ?? undefined,
            sessionId: sessionId ?? undefined,
          }),
        });
        const json = (await res.json()) as {
          booking?: { freezmeBookingCode?: string };
          error?: string;
        };
        if (!active) return;
        window.history.replaceState({}, "", "/bookings");
        if (!res.ok) {
          setError(json.error || "Could not verify Dodo payment.");
          return;
        }
        setDodoNotice(
          `Payment verified via Dodo Payments! Booking ${json.booking?.freezmeBookingCode ?? ""} confirmed.`
        );
        await Promise.all([loadBookings(), refreshUser()]);
      } catch {
        if (active) setError("Network error verifying Dodo payment return.");
      }
    }
    void verifyReturn();
    return () => {
      active = false;
    };
  }, [user?.id, loadBookings, refreshUser]);

  async function handleDemoLogin() {
    setActionId("demo");
    await loginWithDemo("CONSUMER");
    await loadBookings();
    setActionId(null);
  }

  async function handleConfirmHold(bookingId: string) {
    setActionId(bookingId);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway: "RAZORPAY_SIM" }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to confirm hold.");
      }
      await Promise.all([loadBookings(), refreshUser()]);
    } catch {
      setError("Network error confirming booking.");
    } finally {
      setActionId(null);
    }
  }

  async function handleCancelRefund(bookingId: string) {
    setActionId(bookingId);
    setError(null);
    try {
      const reason = cancelReasonById[bookingId]?.trim() || "Change of weekend plans";
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not cancel booking.");
        return;
      }
      setConfirmCancelId(null);
      await Promise.all([loadBookings(), refreshUser()]);
    } catch {
      setError("Network error requesting refund.");
    } finally {
      setActionId(null);
    }
  }

  const visibleBookings =
    statusFilter === "ALL" ? bookings : bookings.filter((b) => b.status === statusFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E5DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <span className="font-mono-data inline-block border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Tier 3 Immutable Transaction Ledger
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#141312]">
            Unified Bookings &amp; Refunds
          </h1>
          <p className="text-sm text-[#5A544C]">
            Track Freezme orchestration holds, partner confirmation codes, Passport rewards, and
            instant cancellation refunds.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 border border-[#141312] bg-white px-4 py-2.5 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
        >
          <Compass className="h-3.5 w-3.5 text-[#D94E28]" />
          Discover Experiences
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse border border-[#E5DDD0] bg-white" />
          ))}
        </div>
      ) : !authenticated ? (
        <div className="border border-[#E5DDD0] bg-white p-8 sm:p-12 text-center space-y-5">
          <Ticket className="mx-auto h-10 w-10 text-[#D94E28]" />
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="font-serif-display text-3xl text-[#141312]">
              Sign in to view your bookings
            </h2>
            <p className="text-sm text-[#5A544C]">
              Every Freezme booking is protected by idempotency keys, 10-minute slot holds, and
              auditable payment &amp; refund records.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={actionId === "demo"}
              onClick={() => void handleDemoLogin()}
              className="inline-flex items-center gap-2 bg-[#D94E28] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
            >
              {actionId === "demo" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              1-Click Demo Consumer Login (Aarav)
            </button>
            <button
              type="button"
              onClick={openAuthModal}
              className="border border-[#141312] bg-white px-5 py-3 text-xs font-semibold text-[#141312]"
            >
              Email Sign In
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`font-mono-data border px-3 py-1.5 text-[11px] font-semibold uppercase transition ${
                    statusFilter === s
                      ? "border-[#141312] bg-[#141312] text-white"
                      : "border-[#E5DDD0] bg-white text-[#5A544C] hover:border-[#141312]"
                  }`}
                >
                  {s.replace("_", " ")}
                </button>
              ))}
            </div>
            <span className="font-mono-data text-xs text-[#5A544C]">
              Showing {visibleBookings.length} of {bookings.length} records
            </span>
          </div>

          {dodoNotice && (
            <div className="flex items-center gap-2 border border-[#236B4E]/40 bg-[#E6F4EE] px-4 py-3 text-xs font-semibold text-[#236B4E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{dodoNotice}</span>
            </div>
          )}

          {error && (
            <div className="border border-[#D94E28]/40 bg-white px-4 py-3 text-xs font-medium text-[#B93D1B]">
              {error}
            </div>
          )}

          {visibleBookings.length === 0 ? (
            <div className="border border-[#E5DDD0] bg-white p-10 text-center space-y-3">
              <p className="font-serif-display text-2xl text-[#141312]">
                No bookings found in this state.
              </p>
              <p className="text-sm text-[#5A544C]">
                Pick any Mumbai experience on Discover, compare suppliers, and reserve a 10:00 hold.
              </p>
              <Link
                href="/"
                className="inline-block bg-[#D94E28] px-5 py-2.5 text-xs font-semibold text-white"
              >
                Explore Experiences
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBookings.map((b) => {
                const statusBadge =
                  b.status === "CONFIRMED"
                    ? "bg-[#E6F4EE] text-[#236B4E] border-[#236B4E]/30"
                    : b.status === "HOLD_RESERVED"
                      ? "bg-[#C98A2C]/15 text-[#916014] border-[#C98A2C]/40"
                      : b.status === "REFUNDED"
                        ? "bg-[#D94E28]/10 text-[#B93D1B] border-[#D94E28]/30"
                        : "bg-[#F3ECE1] text-[#5A544C] border-[#E5DDD0]";

                const payment = b.payments[0];
                const refund = b.refunds?.[0];

                return (
                  <article key={b.id} className="border border-[#E5DDD0] bg-white p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="relative h-20 w-24 shrink-0 overflow-hidden bg-[#1A2130]">
                          <Image
                            src={b.experience.imageUrl}
                            alt={b.experience.title}
                            fill
                            className="object-cover"
                            sizes="96px"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-data text-xs font-bold text-[#141312]">
                              {b.freezmeBookingCode}
                            </span>
                            <span
                              className={`font-mono-data border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge}`}
                            >
                              {b.status}
                            </span>
                            {b.partnerBookingRef && (
                              <span className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[10px] text-[#5A544C]">
                                Partner Ref: {b.partnerBookingRef}
                              </span>
                            )}
                          </div>
                          <h2 className="font-serif-display text-2xl text-[#141312]">
                            {b.experience.title}
                          </h2>
                          <p className="text-xs text-[#5A544C]">
                            {b.partner.name} · {b.slot?.slotLabel || "Selected Slot"} ·{" "}
                            <strong className="font-mono-data text-[#141312]">
                              {b.quantity} {b.quantity === 1 ? "guest" : "guests"}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="text-left md:text-right">
                        <p className="font-mono-data text-2xl font-bold text-[#141312]">
                          {formatInr(b.totalPaidInr)}
                        </p>
                        <p className="font-mono-data text-[11px] text-[#5A544C]">
                          {new Date(b.createdAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>

                    {/* Financial, Gateway & Passport Grid */}
                    <div className="grid grid-cols-2 gap-3 border-y border-[#E5DDD0] bg-[#FAF7F2]/60 p-3.5 sm:grid-cols-4 text-xs">
                      <div>
                        <span className="text-[11px] text-[#5A544C] block">Gateway Record</span>
                        <span className="font-mono-data font-semibold text-[#141312] inline-flex items-center gap-1">
                          <CreditCard className="h-3 w-3 text-[#D94E28]" />
                          {payment?.gateway ?? "SANDBOX"} ({payment?.status ?? "PENDING"})
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#5A544C] block">
                          Platform Commission
                        </span>
                        <span className="font-mono-data font-semibold text-[#141312]">
                          {formatInr(b.commissionInr)} (Net {formatInr(b.netPartnerPayoutInr)})
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#5A544C] block">Passport Used</span>
                        <span className="font-mono-data font-semibold text-[#C98A2C]">
                          {b.passportPointsRedeemed > 0
                            ? `−${b.passportPointsRedeemed} pts (${formatInr(b.passportDiscountInr)})`
                            : "0 pts redeemed"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#5A544C] block">
                          Savings &amp; Fee
                        </span>
                        <span className="font-mono-data font-semibold text-[#236B4E]">
                          Fee {formatInr(b.convenienceFeeInr)} · Saved {formatInr(b.discountInr)}
                        </span>
                      </div>
                    </div>

                    {/* Refund Record Display */}
                    {refund && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D94E28]/30 bg-[#D94E28]/5 px-4 py-2.5 text-xs">
                        <span className="font-semibold text-[#B93D1B]">
                          Refund {refund.status}: {formatInr(refund.amountInr)} returned to original
                          source
                        </span>
                        <span className="font-mono-data text-[#5A544C]">
                          Reason: {refund.reason}
                        </span>
                      </div>
                    )}

                    {/* Action Controls */}
                    {(b.status === "HOLD_RESERVED" || b.status === "CONFIRMED") && (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        {b.status === "HOLD_RESERVED" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={actionId === b.id}
                              onClick={() => void handleConfirmHold(b.id)}
                              className="inline-flex items-center gap-1.5 bg-[#D94E28] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
                            >
                              {actionId === b.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Confirm &amp; Pay Hold
                            </button>
                            <span className="inline-flex items-center gap-1 font-mono-data text-[11px] text-[#916014]">
                              <Timer className="h-3.5 w-3.5" />
                              Hold expires{" "}
                              {new Date(b.holdExpiresAt).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#236B4E] font-medium">
                            {b.experience.cancellationPolicy}
                          </span>
                        )}

                        {confirmCancelId === b.id ? (
                          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            <input
                              type="text"
                              value={cancelReasonById[b.id] ?? "Change of weekend plans"}
                              onChange={(e) =>
                                setCancelReasonById((prev) => ({
                                  ...prev,
                                  [b.id]: e.target.value,
                                }))
                              }
                              placeholder="Cancellation reason"
                              className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#141312]"
                            />
                            <button
                              type="button"
                              disabled={actionId === b.id}
                              onClick={() => void handleCancelRefund(b.id)}
                              className="bg-[#B93D1B] px-3.5 py-1.5 text-xs font-semibold text-white"
                            >
                              {actionId === b.id ? "Processing..." : "Confirm Refund"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="border border-[#E5DDD0] px-3 py-1.5 text-xs text-[#5A544C]"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(b.id)}
                            className="inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5A544C] transition hover:border-[#B93D1B] hover:text-[#B93D1B]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Cancel &amp; Request Refund
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
