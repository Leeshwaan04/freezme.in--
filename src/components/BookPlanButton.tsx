"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Loader2, ShieldCheck, Ticket, Timer, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { payForBookings } from "@/lib/client-payments";
import type { BookingRecord, ComparedOffer } from "@/lib/client-types";
import { ExternalBookingLink, siteNames } from "@/components/ExternalBookingLinks";
import { externalListingsFor } from "@/lib/partners/external-listings";

export interface PlanStopInput {
  id: string;
  timeLabel: string;
  experience: {
    id: string;
    slug: string;
    title: string;
    neighborhood: string;
    /** Used to find the stop's real listing on another booking site */
    freezmeId?: string;
  };
}

interface BookPlanButtonProps {
  stops: PlanStopInput[];
  partySize: number;
  planTitle: string;
  className?: string;
  label?: string;
}

const MAX_STOPS = 4;

function formatInr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function newKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `plan-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** "Book whole plan": every bookable stop of a plan, held together and paid for in one checkout. */
export function BookPlanButton({ stops, partySize, planTitle, className, label }: BookPlanButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ??
          "inline-flex items-center gap-2 bg-[#D94E28] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B93D1B]"
        }
      >
        <CalendarCheck className="h-3.5 w-3.5" />
        {label ?? "Book whole plan"}
      </button>
      {open && (
        <PlanCheckoutDialog
          stops={stops.slice(0, MAX_STOPS)}
          partySize={partySize}
          planTitle={planTitle}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

type StopOffers = { stop: PlanStopInput; offers: ComparedOffer[] };

function PlanCheckoutDialog({
  stops: stopsAtOpen,
  partySize,
  planTitle,
  onClose,
}: {
  stops: PlanStopInput[];
  partySize: number;
  planTitle: string;
  onClose: () => void;
}) {
  const { user, openAuthModal, refreshUser, authModalOpen } = useAuth();
  // Fixed for as long as the dialog is open: parent re-renders must not reset the visitor's choices
  const [stops] = useState(stopsAtOpen);
  const [loading, setLoading] = useState(true);
  const [stopOffers, setStopOffers] = useState<StopOffers[]>([]);
  const [chosenSlot, setChosenSlot] = useState<Record<string, string>>({});
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [quantity, setQuantity] = useState(Math.max(1, Math.min(12, partySize)));
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<{ ok: boolean; discountInr: number; error?: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [holds, setHolds] = useState<BookingRecord[] | null>(null);
  const [confirmed, setConfirmed] = useState<BookingRecord[] | null>(null);
  const [earnedPoints, setEarnedPoints] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const holdsRef = useRef<BookingRecord[] | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);

  // Live slots for every stop
  useEffect(() => {
    let active = true;
    async function load() {
      const results = await Promise.all(
        stops.map(async (stop) => {
          try {
            const res = await fetch(`/api/experiences/${encodeURIComponent(stop.experience.id)}/live-offers`, {
              cache: "no-store",
            });
            const data = (await res.json()) as { offers?: ComparedOffer[] };
            return { stop, offers: (data.offers ?? []).filter((o) => o.supportsUnifiedCheckout) };
          } catch {
            return { stop, offers: [] };
          }
        })
      );
      if (!active) return;
      setStopOffers(results);
      const slots: Record<string, string> = {};
      const on: Record<string, boolean> = {};
      for (const { stop, offers } of results) {
        const best = offers.find((o) => o.availableUnits >= quantity) ?? offers[0];
        if (best) {
          slots[stop.id] = best.slotId;
          on[stop.id] = true;
        }
      }
      setChosenSlot(slots);
      setIncluded(on);
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
    // Loaded once per opening; the guest count is applied to whatever is chosen afterwards
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops]);

  useEffect(() => {
    holdsRef.current = holds;
  }, [holds]);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  // Countdown on the earliest-expiring hold
  useEffect(() => {
    if (!holds || confirmed) return;
    const expiresAt = Math.min(...holds.map((h) => new Date(h.holdExpiresAt).getTime()));
    function tick() {
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [holds, confirmed]);

  const releaseHolds = useCallback(() => {
    for (const hold of holdsRef.current ?? []) {
      if (hold.status === "HOLD_RESERVED") {
        void fetch(`/api/bookings/${encodeURIComponent(hold.id)}/release`, { method: "POST", keepalive: true });
      }
    }
  }, []);

  const confirmedRef = useRef<BookingRecord[] | null>(null);
  useEffect(() => {
    confirmedRef.current = confirmed;
  }, [confirmed]);

  // Set while a payment is starting: the seats must stay held for it, even if the dialog closes
  const payingRef = useRef(false);

  // Closing before paying gives the seats back straight away
  const close = useCallback(() => {
    if (!confirmedRef.current && !payingRef.current) releaseHolds();
    onClose();
  }, [onClose, releaseHolds]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Escape on the sign-in dialog above closes only that dialog
      if (e.key === "Escape" && !authModalOpen) close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, authModalOpen]);

  const selected = useMemo(
    () =>
      stopOffers
        .filter(({ stop }) => included[stop.id] && chosenSlot[stop.id])
        .map(({ stop, offers }) => ({ stop, offer: offers.find((o) => o.slotId === chosenSlot[stop.id])! }))
        .filter((s) => s.offer),
    [stopOffers, included, chosenSlot]
  );
  const notBookable = stopOffers.filter(({ offers }) => offers.length === 0);
  const linkedElsewhere = notBookable.flatMap(({ stop }) =>
    stop.experience.freezmeId ? externalListingsFor(stop.experience.freezmeId) : []
  );
  const maxQuantity = selected.length > 0 ? Math.max(1, Math.min(12, ...selected.map((s) => s.offer.availableUnits))) : 12;
  const subtotals = selected.map((s) => s.offer.finalPriceInr * quantity);
  const largestSubtotal = subtotals.length ? Math.max(...subtotals) : 0;
  const couponDiscount = coupon?.ok ? coupon.discountInr : 0;
  const estimatedTotal = Math.max(0, subtotals.reduce((a, b) => a + b, 0) - couponDiscount);
  const heldTotal = holds?.reduce((sum, h) => sum + h.totalPaidInr, 0) ?? 0;

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setCheckingCoupon(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode.trim(), subtotalInr: largestSubtotal }),
      });
      setCoupon((await res.json()) as { ok: boolean; discountInr: number; error?: string });
    } catch {
      setCoupon({ ok: false, discountInr: 0, error: "Could not check that code right now." });
    } finally {
      setCheckingCoupon(false);
    }
  }

  async function holdPlan() {
    if (!user) {
      openAuthModal();
      return;
    }
    if (selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Fresh key per attempt: a failed attempt releases its holds, so it must never be replayed
          idempotencyKey: newKey(),
          stops: selected.map((s) => ({ slotId: s.offer.slotId, quantity })),
          couponCode: coupon?.ok ? couponCode.trim() : undefined,
        }),
      });
      const data = (await res.json()) as { bookings?: BookingRecord[]; error?: string };
      if (!res.ok || !data.bookings) {
        setError(data.error || "Could not hold seats for this plan.");
        return;
      }
      setHolds(data.bookings);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!holds) return;
    setBusy(true);
    setError(null);
    payingRef.current = true;
    const result = await payForBookings(holds.map((h) => h.id));
    if (!result.ok) {
      payingRef.current = false;
      setError(result.error);
      setBusy(false);
      return;
    }
    if (result.redirected) return; // off to the hosted payment page
    setConfirmed(result.bookings);
    setEarnedPoints(result.earnedPoints);
    setBusy(false);
    void refreshUser();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141312]/65 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Book whole plan"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="relative flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
        <div className="flex shrink-0 items-start justify-between border-b border-[#E5DDD0] bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Book the whole plan · one payment
            </p>
            <h2 className="font-serif-display mt-0.5 text-2xl sm:text-3xl text-[#141312]">{planTitle}</h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="border border-[#E5DDD0] p-2 text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
            aria-label="Close plan checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-[#5A544C]">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking live slots for each stop…
            </p>
          ) : confirmed ? (
            <div className="space-y-4">
              <div className="border border-[#236B4E]/40 bg-[#E6F4EE] p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#236B4E]" />
                  <div>
                    <p className="font-mono-data text-xs font-semibold uppercase tracking-wider text-[#236B4E]">
                      Plan booked
                    </p>
                    <h3 className="font-serif-display mt-1 text-2xl text-[#141312]">
                      You&apos;re booked for {confirmed.length} {confirmed.length === 1 ? "stop" : "stops"}
                    </h3>
                  </div>
                </div>
              </div>
              <ul className="divide-y divide-[#E5DDD0] border border-[#E5DDD0] bg-white">
                {confirmed.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#141312]">{b.experience.title}</p>
                      <p className="text-xs text-[#5A544C]">
                        {b.slot?.slotLabel} · {b.quantity} {b.quantity === 1 ? "guest" : "guests"}
                      </p>
                    </div>
                    <span className="font-mono-data text-xs font-semibold text-[#141312]">{b.freezmeBookingCode}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-[#5A544C]">
                Show each booking code at check-in. Paid {formatInr(confirmed.reduce((s, b) => s + b.totalPaidInr, 0))}
                {earnedPoints > 0 ? ` · +${earnedPoints} Passport points` : ""}. All bookings are final sale.
              </p>
            </div>
          ) : holds ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 bg-[#1A2130] px-4 py-3 text-white">
                <div className="flex items-center gap-2.5">
                  <Timer className="h-4 w-4 text-[#C98A2C]" />
                  <p className="text-sm font-semibold">
                    Seats held for all {holds.length} {holds.length === 1 ? "stop" : "stops"}
                  </p>
                </div>
                <span className="font-mono-data text-xl font-bold">
                  {mm}:{ss}
                </span>
              </div>
              <ul className="divide-y divide-[#E5DDD0] border border-[#E5DDD0] bg-white">
                {holds.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#141312]">{h.experience.title}</p>
                      <p className="text-xs text-[#5A544C]">
                        {h.slot?.slotLabel} · {h.quantity} × {formatInr(h.unitPriceInr)} · {h.freezmeBookingCode}
                      </p>
                    </div>
                    <span className="font-mono-data text-sm font-semibold text-[#141312]">{formatInr(h.totalPaidInr)}</span>
                  </li>
                ))}
              </ul>
              <div className="border border-[#E5DDD0] bg-white px-4 py-3">
                <div className="flex justify-between text-base font-bold text-[#141312]">
                  <span>Total payable</span>
                  <span className="font-mono-data">{formatInr(heldTotal)}</span>
                </div>
                <p className="mt-1 text-right text-[11px] text-[#5A544C]">
                  One payment. Includes GST and all fees. Nothing is added at payment.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <ol className="space-y-3">
                {stopOffers.map(({ stop, offers }) => {
                  const bookable = offers.length > 0;
                  const listings =
                    !bookable && stop.experience.freezmeId ? externalListingsFor(stop.experience.freezmeId) : [];
                  const on = Boolean(included[stop.id]);
                  const offer = offers.find((o) => o.slotId === chosenSlot[stop.id]);
                  return (
                    <li key={stop.id} className="border border-[#E5DDD0] bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono-data text-[11px] font-semibold text-[#C98A2C]">{stop.timeLabel}</p>
                          <p className="font-semibold text-[#141312]">{stop.experience.title}</p>
                          <p className="text-xs text-[#5A544C]">{stop.experience.neighborhood}</p>
                        </div>
                        {bookable ? (
                          <label className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#141312]">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(e) => setIncluded((prev) => ({ ...prev, [stop.id]: e.target.checked }))}
                              aria-label={`Include ${stop.experience.title}`}
                            />
                            Include
                          </label>
                        ) : listings.length > 0 ? (
                          <span className="shrink-0 border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[11px] text-[#5A544C]">
                            Booked on {siteNames(listings)}
                          </span>
                        ) : (
                          <span className="shrink-0 border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[11px] text-[#5A544C]">
                            Not bookable online yet
                          </span>
                        )}
                      </div>
                      {bookable && on && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <select
                            value={chosenSlot[stop.id]}
                            onChange={(e) => setChosenSlot((prev) => ({ ...prev, [stop.id]: e.target.value }))}
                            aria-label={`Slot for ${stop.experience.title}`}
                            className="min-w-0 flex-1 border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs text-[#141312]"
                          >
                            {offers.map((o) => (
                              <option key={o.slotId} value={o.slotId} disabled={o.availableUnits < quantity}>
                                {o.slotLabel} · {formatInr(o.finalPriceInr)}/pp
                                {o.availableUnits < quantity ? ` · only ${o.availableUnits} left` : ""}
                              </option>
                            ))}
                          </select>
                          {offer && (
                            <span className="font-mono-data text-sm font-semibold text-[#141312]">
                              {formatInr(offer.finalPriceInr * quantity)}
                            </span>
                          )}
                        </div>
                      )}
                      {listings.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {listings.map((listing) => (
                            <ExternalBookingLink
                              key={listing.url}
                              listing={listing}
                              freezmeId={stop.experience.freezmeId ?? ""}
                              placement="plan"
                              variant="compact"
                            />
                          ))}
                        </div>
                      )}
                      {!bookable && listings.length === 0 && (
                        <Link
                          href={`/experiences/${stop.experience.slug}`}
                          className="mt-2 inline-block text-xs font-semibold text-[#D94E28] hover:underline"
                        >
                          See details &amp; get notified →
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>

              {selected.length > 0 && (
                <>
                  <div className="flex items-center justify-between border border-[#E5DDD0] bg-white px-4 py-3">
                    <span className="text-sm font-semibold text-[#141312]">Guests</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1 text-sm"
                        aria-label="Fewer guests"
                      >
                        -
                      </button>
                      <span className="font-mono-data w-6 text-center text-sm font-bold" aria-live="polite">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                        className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1 text-sm"
                        aria-label="More guests"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="border border-[#E5DDD0] bg-white px-4 py-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#141312]">
                      <Ticket className="h-3.5 w-3.5 text-[#D94E28]" /> Coupon
                    </p>
                    <div className="flex gap-2">
                      <input
                        value={couponCode}
                        onChange={(e) => {
                          setCouponCode(e.target.value.toUpperCase());
                          setCoupon(null);
                        }}
                        placeholder="Have a code?"
                        aria-label="Coupon code"
                        className="min-w-0 flex-1 border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs uppercase"
                      />
                      <button
                        type="button"
                        onClick={() => void applyCoupon()}
                        disabled={checkingCoupon || !couponCode.trim()}
                        className="border border-[#141312] px-3 py-2 text-xs font-semibold text-[#141312] disabled:opacity-50"
                      >
                        Apply
                      </button>
                    </div>
                    {coupon && (
                      <p role="status" className={`text-xs ${coupon.ok ? "text-[#236B4E]" : "text-[#B93D1B]"}`}>
                        {coupon.ok ? `Coupon applied: −${formatInr(coupon.discountInr)}` : coupon.error}
                      </p>
                    )}
                  </div>

                  <div className="border border-[#E5DDD0] bg-[#F3EEE6] px-4 py-3">
                    <div className="flex justify-between text-sm font-bold text-[#141312]">
                      <span>
                        Estimated total ({selected.length} {selected.length === 1 ? "stop" : "stops"})
                      </span>
                      <span className="font-mono-data">{formatInr(estimatedTotal)}</span>
                    </div>
                    <p className="mt-1 text-right text-[11px] text-[#5A544C]">Includes GST and all fees</p>
                  </div>
                </>
              )}

              {selected.length === 0 && (
                <p className="text-sm text-[#5A544C]">
                  {notBookable.length === stopOffers.length
                    ? linkedElsewhere.length > 0
                      ? `These stops are booked on ${siteNames(linkedElsewhere)}. Each button opens the listing in a new tab, where you book and pay; their prices and refund terms apply.`
                      : "None of these stops can be booked online yet. Open a stop to get notified when it opens."
                    : "Tick at least one stop to book."}
                </p>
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

        <div className="shrink-0 border-t border-[#E5DDD0] bg-white px-5 py-4 sm:px-6 space-y-2">
          {confirmed ? (
            <div className="flex items-center justify-between gap-3">
              <Link href="/bookings" className="border border-[#141312] px-4 py-2.5 text-sm font-semibold text-[#141312]">
                View my bookings →
              </Link>
              <button type="button" onClick={onClose} className="bg-[#D94E28] px-5 py-2.5 text-sm font-semibold text-white">
                Done
              </button>
            </div>
          ) : holds ? (
            <>
              <button
                type="button"
                disabled={busy || secondsLeft === 0}
                onClick={() => void pay()}
                className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-5 py-3.5 text-base font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Pay {formatInr(heldTotal)} securely
              </button>
              <p className="text-center text-[11px] text-[#5A544C]">
                All bookings are final sale — no refunds or cancellations. Please check dates, times and guests.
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
            </>
          ) : (
            <button
              type="button"
              disabled={loading || busy || selected.length === 0}
              onClick={() => void holdPlan()}
              className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-5 py-3.5 text-base font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Timer className="h-4 w-4" />}
              {user
                ? `Hold ${selected.length} ${selected.length === 1 ? "stop" : "stops"} · ${formatInr(estimatedTotal)}`
                : "Sign in to hold your seats"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
