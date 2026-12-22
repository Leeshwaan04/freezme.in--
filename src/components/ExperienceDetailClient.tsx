"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { BookingCheckoutModal } from "@/components/BookingCheckoutModal";
import {
  formatInr,
  type BookingRecord,
  type ComparedOffer,
  type ExperienceSummary,
} from "@/lib/client-types";

interface ExperienceDetailClientProps {
  experience: ExperienceSummary & {
    primaryPartner: {
      id: string;
      code: string;
      name: string;
      adapterType: string;
    };
  };
  initialOffers: ComparedOffer[];
  checkedAt: string;
}

export function ExperienceDetailClient({
  experience,
  initialOffers,
  checkedAt: initialCheckedAt,
}: ExperienceDetailClientProps) {
  const [offers, setOffers] = useState<ComparedOffer[]>(initialOffers);
  const [checkedAt, setCheckedAt] = useState(initialCheckedAt);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partySize, setPartySize] = useState(2);
  const [selectedOffer, setSelectedOffer] = useState<ComparedOffer | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  async function handleRefreshOffers() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/experiences/${encodeURIComponent(experience.id)}/live-offers`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        offers?: ComparedOffer[];
        checkedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not refresh live supplier availability.");
        return;
      }
      setOffers(data.offers ?? []);
      setCheckedAt(data.checkedAt || new Date().toISOString());
    } catch {
      setError("Network error while querying partner adapters.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      aria-label="Live Supplier Comparison"
      className="rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-7 shadow-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFE8DC] pb-4">
        <div>
          <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            USP 3 · One Experience, Multiple Suppliers
          </p>
          <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312] mt-0.5">
            Compare Live Slots, Offers &amp; Fees
          </h2>
          <p className="text-xs text-[#5A544C] mt-1">
            Last synced{" "}
            <span className="font-mono-data" suppressHydrationWarning>
              {new Date(checkedAt).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </span>{" "}
            · All-in per-person pricing including partner convenience fees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#141312]">
            <Users className="h-3.5 w-3.5 text-[#D94E28]" />
            <span>Guests</span>
            <select
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value))}
              className="bg-transparent font-mono-data outline-none"
              aria-label="Guest count"
            >
              {[1, 2, 3, 4, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleRefreshOffers}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#141312] px-3.5 py-1.5 text-xs font-semibold text-[#141312] hover:bg-[#141312] hover:text-white transition disabled:opacity-60"
          >
            {refreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh Live Slots
          </button>
        </div>
      </div>

      {confirmedBooking && (
        <div className="rounded-xl border border-[#1B6B4A]/30 bg-[#1B6B4A]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#1B6B4A] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#141312]">
                Booking Confirmed · {confirmedBooking.freezmeBookingCode}
              </p>
              <p className="text-xs text-[#5A544C]">
                Total paid {formatInr(confirmedBooking.totalPaidInr)} across{" "}
                {confirmedBooking.quantity} ticket(s).
              </p>
            </div>
          </div>
          <Link
            href="/bookings"
            className="inline-flex items-center justify-center rounded-lg bg-[#141312] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
          >
            View My Booking
          </Link>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#D94E28]/30 bg-[#D94E28]/10 px-4 py-3 text-xs font-medium text-[#9A2E12]">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[#C98A2C]/40 bg-[#FFFDF8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#141312]">
          Save ₹200 instantly with coupon{" "}
          <strong className="font-mono-data text-[#D94E28]">FREEZME200</strong> (orders ₹999+) or{" "}
          <strong className="font-mono-data text-[#D94E28]">MUMBAI15</strong> (15% off ₹1,500+).
        </span>
        <Link href="/passport" className="font-semibold text-[#1B6B4A] hover:underline">
          ₹0 fees with Passport Pro →
        </Link>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D9CEBE] bg-[#FAF6F0] p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-[#141312]">
            No live bookable inventory synced right now
          </p>
          <p className="text-xs text-[#5A544C]">
            Catalog indicative price starts around {formatInr(experience.indicativePriceInr)}/person
            via {experience.primaryPartner.name}. Indicative catalog pricing is never billed without
            a live confirmed supplier slot.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {offers.map((offer, idx) => {
            const isCheapest = idx === 0;
            return (
              <div
                key={offer.slotId}
                className={`rounded-2xl border p-4 sm:p-5 transition ${
                  isCheapest
                    ? "border-[#1B6B4A] bg-[#F7FCF9]"
                    : "border-[#E5DDD0] bg-[#FAF6F0]/60"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base text-[#141312]">
                        {offer.supplierDisplayName}
                      </span>
                      {isCheapest && (
                        <span className="rounded-full bg-[#1B6B4A] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold uppercase tracking-wider text-white">
                          Best Value
                        </span>
                      )}
                      {offer.isLiveConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#1B6B4A]/30 px-2 py-0.5 text-[11px] font-medium text-[#1B6B4A]">
                          <ShieldCheck className="h-3 w-3" />
                          Live Verified
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Indicative Cache
                        </span>
                      )}
                      {offer.offerLabel && (
                        <span className="rounded-full bg-[#D94E28]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#D94E28]">
                          {offer.offerLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A544C]">
                      <span className="inline-flex items-center gap-1 font-medium text-[#141312]">
                        <Clock className="h-3.5 w-3.5 text-[#D94E28]" />
                        {offer.slotLabel}
                      </span>
                      <span>
                        Base {formatInr(offer.basePriceInr)} + Fee{" "}
                        {offer.convenienceFeeInr === 0 ? (
                          <strong className="text-[#1B6B4A]">₹0 (Zero Fee)</strong>
                        ) : (
                          formatInr(offer.convenienceFeeInr)
                        )}
                      </span>
                      {offer.discountInr > 0 && (
                        <span className="text-[#1B6B4A] font-medium">
                          Offer -{formatInr(offer.discountInr)}
                        </span>
                      )}
                      <span className="font-mono-data">
                        {offer.availableUnits} seats left
                        {offer.seatSummary ? ` · ${offer.seatSummary}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 border-t md:border-t-0 border-[#E5DDD0] pt-3 md:pt-0">
                    <div className="text-left md:text-right">
                      <p className="font-mono-data text-xl font-bold text-[#141312]">
                        {formatInr(offer.finalPriceInr)}
                        <span className="text-xs font-normal text-[#5A544C]">/pp</span>
                      </p>
                      <p className="text-[11px] text-[#5A544C]">
                        Total ({partySize}x):{" "}
                        <span className="font-semibold text-[#141312]">
                          {formatInr(offer.finalPriceInr * partySize)}
                        </span>
                      </p>
                    </div>

                    {offer.supportsUnifiedCheckout ? (
                      <button
                        type="button"
                        onClick={() => setSelectedOffer(offer)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#141312] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28] transition shrink-0"
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        Book Instant Seat
                      </button>
                    ) : offer.affiliateUrl ? (
                      <a
                        href={offer.affiliateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#141312] px-4 py-2.5 text-xs font-semibold text-[#141312] hover:bg-[#141312] hover:text-white transition shrink-0"
                      >
                        Open Partner
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedOffer && (
        <BookingCheckoutModal
          offer={selectedOffer}
          experience={experience}
          defaultQuantity={partySize}
          onClose={() => setSelectedOffer(null)}
          onConfirmed={(booking) => {
            setConfirmedBooking(booking);
            setSelectedOffer(null);
          }}
        />
      )}
    </section>
  );
}
