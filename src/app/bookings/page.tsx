"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Ticket, CheckCircle2, Timer, Loader2, CreditCard, Compass, XCircle } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatInr, type BookingRecord } from "@/lib/client-types";
import { payForBooking } from "@/lib/client-payments";

const STATUS_FILTERS = [
  { key: "ALL", label: "All" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "HOLD_RESERVED", label: "Awaiting payment" },
  { key: "CLOSED", label: "Closed" },
] as const;

const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmed",
  HOLD_RESERVED: "Awaiting payment",
  EXPIRED: "Hold expired",
  CANCELLED: "Released",
  REFUNDED: "Closed",
  INITIATED: "Started",
};

export default function BookingsPage() {
  const { user, refreshUser, openAuthModal } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]["key"]>("ALL");
  const [actionId, setActionId] = useState<string | null>(null);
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
          bookings?: Array<{ freezmeBookingCode?: string }>;
          errors?: Array<{ error: string }>;
          error?: string;
        };
        if (!active) return;
        window.history.replaceState({}, "", "/bookings");
        if (!res.ok) {
          setError(json.error || "We could not verify that payment. If you were charged, contact support with your booking code.");
          return;
        }
        if (json.bookings) {
          // A whole plan paid in one go
          const codes = json.bookings.map((b) => b.freezmeBookingCode).filter(Boolean).join(", ");
          setDodoNotice(`Payment received! Your plan is booked: ${codes}.`);
          if (json.errors?.length) {
            setError(`Some stops need attention: ${json.errors.map((e) => e.error).join(" ")}`);
          }
        } else {
          setDodoNotice(`Payment received! Booking ${json.booking?.freezmeBookingCode ?? ""} is confirmed.`);
        }
        await Promise.all([loadBookings(), refreshUser()]);
      } catch {
        if (active) setError("Network error while confirming your payment. Refresh this page in a moment.");
      }
    }
    void verifyReturn();
    return () => {
      active = false;
    };
  }, [user?.id, loadBookings, refreshUser]);


  async function handlePay(bookingId: string) {
    setActionId(bookingId);
    setError(null);
    const result = await payForBooking(bookingId);
    if (!result.ok) {
      setError(result.error);
      setActionId(null);
      return;
    }
    if (!result.redirected) {
      await Promise.all([loadBookings(), refreshUser()]);
      setActionId(null);
    }
  }

  async function handleRelease(bookingId: string) {
    setActionId(bookingId);
    setError(null);
    try {
      await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/release`, { method: "POST" });
      await Promise.all([loadBookings(), refreshUser()]);
    } catch {
      setError("Network error releasing your hold.");
    } finally {
      setActionId(null);
    }
  }

  const visibleBookings =
    statusFilter === "ALL"
      ? bookings
      : statusFilter === "CLOSED"
        ? bookings.filter((b) => ["EXPIRED", "CANCELLED", "REFUNDED"].includes(b.status))
        : bookings.filter((b) => b.status === statusFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[#E5DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="font-serif-display text-4xl text-[#141312] sm:text-5xl">My Bookings</h1>
          <p className="text-sm text-[#5A544C]">
            Your confirmation codes, payments and Passport rewards. Show your code at check-in. All bookings are
            final sale.
          </p>
        </div>

        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 border border-[#141312] bg-white px-4 py-2.5 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
        >
          <Compass className="h-3.5 w-3.5 text-[#D94E28]" />
          Discover experiences
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse border border-[#E5DDD0] bg-white" />
          ))}
        </div>
      ) : !authenticated ? (
        <div className="space-y-5 border border-[#E5DDD0] bg-white p-8 text-center sm:p-12">
          <Ticket className="mx-auto h-10 w-10 text-[#D94E28]" />
          <div className="mx-auto max-w-md space-y-2">
            <h2 className="font-serif-display text-3xl text-[#141312]">Sign in to see your bookings</h2>
            <p className="text-sm text-[#5A544C]">
              We&apos;ll email you a 6-digit code — no password needed.
            </p>
          </div>
          <button
            type="button"
            onClick={openAuthModal}
            className="bg-[#D94E28] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B]"
          >
            Sign in with email
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter bookings">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === f.key}
                  onClick={() => setStatusFilter(f.key)}
                  className={`border px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === f.key
                      ? "border-[#141312] bg-[#141312] text-white"
                      : "border-[#E5DDD0] bg-white text-[#5A544C] hover:border-[#141312]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="font-mono-data text-xs text-[#5A544C]">
              {visibleBookings.length} of {bookings.length}
            </span>
          </div>

          {dodoNotice && (
            <div
              role="status"
              className="flex items-center gap-2 border border-[#236B4E]/40 bg-[#E6F4EE] px-4 py-3 text-xs font-semibold text-[#236B4E]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{dodoNotice}</span>
            </div>
          )}

          {error && (
            <div role="alert" className="border border-[#D94E28]/40 bg-white px-4 py-3 text-xs font-medium text-[#B93D1B]">
              {error}
            </div>
          )}

          {visibleBookings.length === 0 ? (
            <div className="space-y-3 border border-[#E5DDD0] bg-white p-10 text-center">
              <p className="font-serif-display text-2xl text-[#141312]">
                {bookings.length === 0 ? "No bookings yet." : "Nothing here."}
              </p>
              <p className="text-sm text-[#5A544C]">
                Pick a Mumbai experience, choose a slot, and we&apos;ll hold your seats for 10 minutes while you pay.
              </p>
              <Link href="/explore" className="inline-block bg-[#D94E28] px-5 py-2.5 text-xs font-semibold text-white">
                Explore experiences
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBookings.map((b) => {
                const statusBadge =
                  b.status === "CONFIRMED"
                    ? "border-[#236B4E]/30 bg-[#E6F4EE] text-[#236B4E]"
                    : b.status === "HOLD_RESERVED"
                      ? "border-[#C98A2C]/40 bg-[#C98A2C]/15 text-[#916014]"
                      : "border-[#E5DDD0] bg-[#F3ECE1] text-[#5A544C]";
                const payment = b.payments[0];
                const holdLive = b.status === "HOLD_RESERVED" && new Date(b.holdExpiresAt) > new Date();

                return (
                  <article key={b.id} className="space-y-4 border border-[#E5DDD0] bg-white p-5 sm:p-6">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="relative h-20 w-24 shrink-0 overflow-hidden bg-[#1A2130]">
                          <Image src={b.experience.imageUrl} alt={b.experience.title} fill className="object-cover" sizes="96px" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-data text-xs font-bold text-[#141312]">{b.freezmeBookingCode}</span>
                            <span className={`font-mono-data border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge}`}>
                              {STATUS_LABEL[b.status] ?? b.status}
                            </span>
                          </div>
                          <h2 className="font-serif-display text-2xl text-[#141312]">{b.experience.title}</h2>
                          <p className="text-xs text-[#5A544C]">
                            {b.partner.name} · {b.slot?.slotLabel || "Selected slot"} ·{" "}
                            <strong className="font-mono-data text-[#141312]">
                              {b.quantity} {b.quantity === 1 ? "guest" : "guests"}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="text-left md:text-right">
                        <p className="font-mono-data text-2xl font-bold text-[#141312]">{formatInr(b.totalPaidInr)}</p>
                        <p className="font-mono-data text-[11px] text-[#5A544C]">
                          {new Date(b.createdAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Kolkata",
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 border-y border-[#E5DDD0] bg-[#FAF7F2]/60 p-3.5 text-xs sm:grid-cols-3">
                      <div>
                        <span className="block text-[11px] text-[#5A544C]">Payment</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#141312]">
                          <CreditCard className="h-3 w-3 text-[#D94E28]" />
                          {payment?.status === "CAPTURED"
                            ? "Paid"
                            : b.totalPaidInr === 0 && b.status === "CONFIRMED"
                              ? "Covered by Passport points"
                              : "Not paid"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#5A544C]">Passport points used</span>
                        <span className="font-semibold text-[#C98A2C]">
                          {b.passportPointsRedeemed > 0
                            ? `−${b.passportPointsRedeemed} pts (${formatInr(b.passportDiscountInr)})`
                            : "None"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#5A544C]">Fees &amp; savings</span>
                        <span className="font-semibold text-[#236B4E]">
                          Fee {formatInr(b.convenienceFeeInr)} · Saved {formatInr(b.discountInr)}
                        </span>
                      </div>
                    </div>

                    {b.status === "CONFIRMED" && (
                      <p className="flex items-center gap-2 text-xs font-medium text-[#236B4E]">
                        <CheckCircle2 className="h-4 w-4" />
                        Show code <strong className="font-mono-data">{b.freezmeBookingCode}</strong> at check-in. All sales are final.
                      </p>
                    )}

                    {b.status === "HOLD_RESERVED" && (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          {holdLive ? (
                            <button
                              type="button"
                              disabled={actionId === b.id}
                              onClick={() => void handlePay(b.id)}
                              className="inline-flex items-center gap-1.5 bg-[#D94E28] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
                            >
                              {actionId === b.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                              Complete payment
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-[#916014]">This hold has expired. Pick the slot again.</span>
                          )}
                          <span className="font-mono-data inline-flex items-center gap-1 text-[11px] text-[#916014]">
                            <Timer className="h-3.5 w-3.5" />
                            Hold expires{" "}
                            {new Date(b.holdExpiresAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Asia/Kolkata",
                            })}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={actionId === b.id}
                          onClick={() => void handleRelease(b.id)}
                          className="inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312] disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Release hold
                        </button>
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
