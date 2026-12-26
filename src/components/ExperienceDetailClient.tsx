"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CheckCircle2, Clock, Loader2, RefreshCw, ShieldCheck, Ticket, Users } from "lucide-react";
import { BookingCheckoutModal } from "@/components/BookingCheckoutModal";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import {
  ExternalBookingLink,
  ExternalBookingNote,
  siteNames,
} from "@/components/ExternalBookingLinks";
import type { ExternalListing } from "@/lib/partners/external-listings";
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
  /** Real listings on other booking sites, used when Freezme has no slots of its own */
  externalListings?: ExternalListing[];
}

export function ExperienceDetailClient({
  experience,
  initialOffers,
  checkedAt: initialCheckedAt,
  externalListings = [],
}: ExperienceDetailClientProps) {
  const [offers, setOffers] = useState<ComparedOffer[]>(initialOffers);
  const [checkedAt, setCheckedAt] = useState(initialCheckedAt);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partySize, setPartySize] = useState(2);
  const [selectedOffer, setSelectedOffer] = useState<ComparedOffer | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [showBookBar, setShowBookBar] = useState(false);

  // Phones: until the slot picker is on screen, keep the price and a way to it in reach
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setShowBookBar(!entry.isIntersecting && entry.boundingClientRect.top > 0);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const lowestPrice = offers.length > 0 ? Math.min(...offers.map((o) => o.finalPriceInr)) : null;
  // No Freezme slots, but bookable on another site: send people there instead
  const linkOutOnly = offers.length === 0 && externalListings.length > 0;
  const firstListing = externalListings[0];

  async function handleRefreshOffers() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/experiences/${encodeURIComponent(experience.id)}/live-offers`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        offers?: ComparedOffer[];
        checkedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not refresh availability.");
        return;
      }
      setOffers(data.offers ?? []);
      setCheckedAt(data.checkedAt || new Date().toISOString());
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      ref={sectionRef}
      id="book"
      aria-label="Book this experience"
      className="scroll-mt-24 rounded-2xl border border-[#E5DDD0] bg-white p-5 sm:p-7 shadow-sm space-y-5"
    >
      {/* Phone quick-booking bar, rendered into <body> so no surrounding layout can shift it off the bottom edge */}
      {showBookBar &&
        createPortal(
          <div
            className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5DDD0] bg-white px-4 py-3 shadow-[0_-6px_20px_rgba(20,19,18,0.08)] lg:hidden"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
            role="region"
            aria-label="Quick booking"
          >
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div className="min-w-0">
                {linkOutOnly ? (
                  <>
                    <p className="text-sm font-semibold text-[#141312]">Prices on the booking site</p>
                    <p className="truncate text-[11px] text-[#5A544C]">
                      Booked on {siteNames(externalListings)}
                    </p>
                  </>
                ) : lowestPrice !== null ? (
                  <>
                    <p className="font-mono-data text-base font-bold text-[#141312]">
                      From {formatInr(lowestPrice)}
                      <span className="text-xs font-normal text-[#5A544C]">/person</span>
                    </p>
                    <p className="truncate text-[11px] text-[#5A544C]">
                      {offers.length} {offers.length === 1 ? "slot" : "slots"} open · GST and fees
                      included
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-[#141312]">Not open for booking yet</p>
                    <p className="truncate text-[11px] text-[#5A544C]">
                      Get ₹200 off when it opens
                    </p>
                  </>
                )}
              </div>
              {linkOutOnly && firstListing ? (
                <ExternalBookingLink
                  listing={firstListing}
                  freezmeId={experience.freezmeId}
                  placement="phone-bar"
                  className="shrink-0"
                />
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    sectionRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    })
                  }
                  className="shrink-0 rounded-xl bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B]"
                >
                  {lowestPrice !== null ? "Pick a slot" : "Get notified"}
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
      {linkOutOnly ? (
        <div className="space-y-4">
          <div className="border-b border-[#EFE8DC] pb-4">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Where to book
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312] mt-0.5">
              Book on {siteNames(externalListings)}
            </h2>
            <p className="text-xs text-[#5A544C] mt-1">
              <ExternalBookingNote listings={externalListings} />
            </p>
          </div>
          <ul className="space-y-3">
            {externalListings.map((listing) => (
              <li
                key={listing.url}
                className="flex flex-col gap-3 rounded-2xl border border-[#E5DDD0] bg-[#FAF6F0]/60 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141312]">{listing.label}</p>
                  <p className="text-[11px] text-[#5A544C]">
                    Link checked{" "}
                    {new Date(`${listing.checkedOn}T00:00:00+05:30`).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                </div>
                <ExternalBookingLink
                  listing={listing}
                  freezmeId={experience.freezmeId}
                  placement="detail"
                  className="shrink-0"
                />
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#5A544C]">
            Freezme isn&apos;t part of {siteNames(externalListings)}. We link to the listing so you
            can book there directly; any problem with that booking is handled by them.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFE8DC] pb-4">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
                Book your seats
              </p>
              <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312] mt-0.5">
                Pick a slot
              </h2>
              <p className="text-xs text-[#5A544C] mt-1">
                Availability checked{" "}
                <span className="font-mono-data" suppressHydrationWarning>
                  {new Date(checkedAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </span>{" "}
                · Prices are per person and include all fees.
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
                Refresh availability
              </button>
            </div>
          </div>

          {confirmedBooking && (
            <div className="rounded-xl border border-[#1B6B4A]/30 bg-[#1B6B4A]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-[#1B6B4A] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#141312]">
                    Booking confirmed · {confirmedBooking.freezmeBookingCode}
                  </p>
                  <p className="text-xs text-[#5A544C]">
                    Total paid {formatInr(confirmedBooking.totalPaidInr)} across{" "}
                    {confirmedBooking.quantity} guest
                    {confirmedBooking.quantity > 1 ? "s" : ""}.
                  </p>
                </div>
              </div>
              <Link
                href="/bookings"
                className="inline-flex items-center justify-center rounded-lg bg-[#141312] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
              >
                View my booking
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
              Save ₹200 with coupon{" "}
              <strong className="font-mono-data text-[#D94E28]">FREEZME200</strong> on orders ₹999+
              (once per account).
            </span>
            <Link href="/passport" className="font-semibold text-[#1B6B4A] hover:underline">
              ₹0 fees with Passport Pro →
            </Link>
          </div>

          {offers.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-dashed border-[#D9CEBE] bg-[#FAF6F0] p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[#141312]">
                  Not open for online booking yet
                </p>
                <p className="text-xs text-[#5A544C]">
                  {experience.title} is on our Mumbai list (around{" "}
                  {formatInr(experience.indicativePriceInr)} per person), but the venue hasn&apos;t
                  opened bookable slots on Freezme yet. We never charge for anything we can&apos;t
                  confirm.
                </p>
              </div>
              <LeadMagnetStrip
                defaultNeighborhood={experience.neighborhood}
                compactTitle={`Tell me when ${experience.title} opens for booking`}
              />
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
                          {isCheapest && offers.length > 1 && (
                            <span className="rounded-full bg-[#1B6B4A] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold uppercase tracking-wider text-white">
                              Lowest price
                            </span>
                          )}
                          {offer.isLiveConfirmed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#1B6B4A]/30 px-2 py-0.5 text-[11px] font-medium text-[#1B6B4A]">
                              <ShieldCheck className="h-3 w-3" />
                              Confirmed by venue
                            </span>
                          ) : null}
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
                              <strong className="text-[#1B6B4A]">₹0</strong>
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

                        <button
                          type="button"
                          onClick={() => setSelectedOffer(offer)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#141312] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28] transition shrink-0"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          Book seats
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {offers.length > 0 && externalListings.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] px-4 py-3 text-xs text-[#5A544C]">
              <span>
                Also listed on {siteNames(externalListings)}, with their own prices and terms.
              </span>
              <span className="flex flex-wrap gap-2">
                {externalListings.map((listing) => (
                  <ExternalBookingLink
                    key={listing.url}
                    listing={listing}
                    freezmeId={experience.freezmeId}
                    placement="detail-also"
                    variant="compact"
                    label={`See on ${listing.platform === "VENUE" ? "venue site" : siteNames([listing])}`}
                  />
                ))}
              </span>
            </div>
          )}
        </>
      )}

      {selectedOffer && (
        <BookingCheckoutModal
          offer={selectedOffer}
          experience={experience}
          defaultQuantity={partySize}
          onClose={() => setSelectedOffer(null)}
          onConfirmed={(booking) => {
            // Keep the checkout open so the customer sees their receipt; just refresh seat counts behind it.
            setConfirmedBooking(booking);
            void handleRefreshOffers();
          }}
        />
      )}
    </section>
  );
}
