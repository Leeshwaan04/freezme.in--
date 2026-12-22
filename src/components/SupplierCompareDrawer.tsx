"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  X,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Clock,
  MapPin,
  Star,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  formatInr,
  type ComparedOffer,
  type ExperienceDetailResponse,
  type ExperienceSummary,
} from "@/lib/client-types";

interface SupplierCompareDrawerProps {
  experienceId: string | null;
  partySize?: number;
  onClose: () => void;
  onSelectOffer: (offer: ComparedOffer, experience: ExperienceSummary) => void;
  onJumpExperience?: (experienceId: string) => void;
}

export function SupplierCompareDrawer({
  experienceId,
  partySize = 2,
  onClose,
  onSelectOffer,
  onJumpExperience,
}: SupplierCompareDrawerProps) {
  const [detail, setDetail] = useState<ExperienceDetailResponse | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!experienceId) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [experienceId, onClose]);

  useEffect(() => {
    if (!experienceId) return;
    let active = true;

    async function loadExperience() {
      try {
        const res = await fetch(`/api/experiences/${encodeURIComponent(experienceId!)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as ExperienceDetailResponse & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Could not load supplier comparison.");
          setLoadedId(experienceId);
          return;
        }
        setError(null);
        setDetail(data);
        setLoadedId(experienceId);
      } catch {
        if (!active) return;
        setError("Network error while querying partner adapters.");
        setLoadedId(experienceId);
      }
    }

    void loadExperience();
    return () => {
      active = false;
    };
  }, [experienceId]);

  if (!experienceId) return null;

  const isLoading = loadedId !== experienceId;

  async function handleRefreshOffers() {
    if (!experienceId || !detail) return;
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/experiences/${encodeURIComponent(experienceId)}/live-offers`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        offers?: ComparedOffer[];
        fromCache?: boolean;
        checkedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Failed to refresh live partner rates.");
        return;
      }
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              liveOffers: data.offers ?? prev.liveOffers,
              fromCache: Boolean(data.fromCache),
              checkedAt: data.checkedAt ?? new Date().toISOString(),
            }
          : prev
      );
    } catch {
      setError("Failed to refresh live partner quotes.");
    } finally {
      setRefreshing(false);
    }
  }

  const offers = detail?.liveOffers ?? [];
  const lowestPrice = offers.length > 0 ? Math.min(...offers.map((o) => o.finalPriceInr)) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141312]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Supplier Comparison Drawer"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E5DDD0] bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              One Experience · Multiple Suppliers
            </p>
            <h2 className="font-serif-display text-2xl text-[#141312]">
              Live Availability &amp; Fee Comparison
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#E5DDD0] p-2 text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
            aria-label="Close supplier comparison drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {isLoading ? (
            <div className="space-y-4">
              <div className="h-48 w-full animate-pulse bg-[#E5DDD0]/60" />
              <div className="h-6 w-2/3 animate-pulse bg-[#E5DDD0]/60" />
              <div className="h-28 w-full animate-pulse bg-[#E5DDD0]/50" />
              <div className="h-28 w-full animate-pulse bg-[#E5DDD0]/50" />
            </div>
          ) : error && !detail ? (
            <div className="border border-[#D94E28]/40 bg-white p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#B93D1B]">{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="border border-[#141312] px-4 py-2 text-xs font-semibold text-[#141312]"
              >
                Close
              </button>
            </div>
          ) : detail ? (
            <>
              {/* Experience Hero Card */}
              <div className="border border-[#E5DDD0] bg-white overflow-hidden">
                <div className="relative h-48 w-full bg-[#1A2130]">
                  <Image
                    src={detail.experience.imageUrl}
                    alt={detail.experience.title}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 640px"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141312]/80 via-[#141312]/20 to-transparent" />
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                    <span className="font-mono-data bg-[#141312]/90 px-2.5 py-1 text-[11px] font-medium text-[#FAF7F2]">
                      {detail.experience.freezmeId}
                    </span>
                    <span className="bg-white/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#141312]">
                      {detail.experience.category}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <h3 className="font-serif-display text-2xl sm:text-3xl leading-tight">
                      {detail.experience.title}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#FAF7F2]/90">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#D94E28]" />
                        {detail.experience.neighborhood}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#C98A2C]" />
                        {detail.experience.durationMinutes} mins
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-data">
                        <Star className="h-3.5 w-3.5 fill-[#C98A2C] text-[#C98A2C]" />
                        {detail.experience.rating.toFixed(1)} ({detail.experience.reviewCount})
                      </span>
                    </p>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3">
                  <p className="text-sm leading-relaxed text-[#5A544C]">
                    {detail.experience.description}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DDD0] pt-3 text-xs text-[#5A544C]">
                    <span className="inline-flex items-center gap-1.5 text-[#236B4E] font-medium">
                      <ShieldCheck className="h-4 w-4" />
                      {detail.experience.cancellationPolicy}
                    </span>
                    <span className="font-mono-data text-[11px]">
                      Catalog est. {formatInr(detail.experience.indicativePriceInr)}/pp
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Supplier Comparison Bar */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#141312]">
                      Compare Live Supplier Offers ({offers.length})
                    </h4>
                    <p className="font-mono-data text-[11px] text-[#5A544C]">
                      Tier 2 live quotes ·{" "}
                      {detail.fromCache ? "Cached (<20s TTL)" : "Fresh adapter sync"} · Party size{" "}
                      {partySize}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={refreshing}
                    onClick={() => void handleRefreshOffers()}
                    className="inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#141312] transition hover:border-[#D94E28]"
                  >
                    {refreshing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 text-[#D94E28]" />
                    )}
                    Refresh Live Quotes
                  </button>
                </div>

                {error && (
                  <p className="border border-[#D94E28]/30 bg-[#D94E28]/10 px-3 py-2 text-xs text-[#B93D1B]">
                    {error}
                  </p>
                )}

                {offers.length === 0 ? (
                  <div className="border border-[#E5DDD0] bg-white p-6 text-center text-sm text-[#5A544C]">
                    All live supplier slots for this experience are currently sold out or paused by
                    Admin. Check back shortly or explore paired venues below.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {offers.map((offer) => {
                      const isBestPrice = lowestPrice !== null && offer.finalPriceInr === lowestPrice;
                      const channelLabel =
                        offer.bookingChannel === "DIRECT_MERCHANT"
                          ? "Direct Merchant"
                          : offer.bookingChannel === "UNIFIED_API"
                            ? "Authorized API"
                            : "Affiliate Redirect";

                      return (
                        <div
                          key={offer.slotId}
                          className={`border bg-white p-4 transition ${
                            isBestPrice
                              ? "border-[#236B4E] shadow-sm"
                              : "border-[#E5DDD0] hover:border-[#141312]/40"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#141312]">
                                  {offer.supplierDisplayName}
                                </span>
                                <span className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-medium uppercase text-[#5A544C]">
                                  {channelLabel}
                                </span>
                                {offer.isLiveConfirmed && (
                                  <span className="inline-flex items-center gap-1 bg-[#E6F4EE] px-2 py-0.5 text-[10px] font-semibold text-[#236B4E]">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Live Verified
                                  </span>
                                )}
                                {isBestPrice && (
                                  <span className="bg-[#D94E28] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                                    Lowest Total
                                  </span>
                                )}
                              </div>

                              <p className="font-mono-data text-xs font-medium text-[#141312]">
                                {offer.slotLabel}
                              </p>
                              {offer.seatSummary && (
                                <p className="text-xs text-[#5A544C]">{offer.seatSummary}</p>
                              )}
                              {offer.offerLabel && (
                                <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#C98A2C]">
                                  <Sparkles className="h-3 w-3" />
                                  {offer.offerLabel}
                                </p>
                              )}
                            </div>

                            <div className="sm:text-right shrink-0">
                              <div className="font-mono-data text-xl font-semibold text-[#141312]">
                                {formatInr(offer.finalPriceInr)}
                                <span className="text-xs font-normal text-[#5A544C]"> /pp</span>
                              </div>
                              <div className="font-mono-data text-[11px] text-[#5A544C]">
                                Base {formatInr(offer.basePriceInr)}
                                {offer.convenienceFeeInr > 0
                                  ? ` + Fee ${formatInr(offer.convenienceFeeInr)}`
                                  : " + ₹0 fee"}
                                {offer.discountInr > 0 ? ` − ${formatInr(offer.discountInr)}` : ""}
                              </div>
                              <div className="font-mono-data mt-1 text-[11px] text-[#236B4E]">
                                {offer.availableUnits} units open
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DDD0] pt-3">
                            <span className="font-mono-data text-[11px] text-[#5A544C]">
                              Party total ({partySize}x):{" "}
                              <strong className="text-[#141312]">
                                {formatInr(offer.finalPriceInr * partySize)}
                              </strong>
                            </span>

                            {offer.supportsUnifiedCheckout ? (
                              <button
                                type="button"
                                onClick={() => onSelectOffer(offer, detail.experience)}
                                className="inline-flex items-center gap-1.5 bg-[#D94E28] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
                              >
                                Book via Freezme
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <a
                                href={
                                  offer.affiliateUrl && /^https?:\/\//i.test(offer.affiliateUrl)
                                    ? offer.affiliateUrl
                                    : "#"
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 border border-[#141312] bg-white px-4 py-2 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
                              >
                                Continue to Partner
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Experience Graph Pairings */}
              {detail.experience.outgoingEdges?.length > 0 && (
                <div className="border-t border-[#E5DDD0] pt-5 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#141312]">
                    Experience Graph Pairings
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detail.experience.outgoingEdges.map((edge) => (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onJumpExperience?.(edge.toExperience.id)}
                        className="flex items-start gap-3 border border-[#E5DDD0] bg-white p-3 text-left transition hover:border-[#D94E28]"
                      >
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden bg-[#1A2130]">
                          <Image
                            src={edge.toExperience.imageUrl}
                            alt={edge.toExperience.title}
                            fill
                            className="object-cover"
                            sizes="56px"
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#D94E28]">
                            {edge.relationType.replace(/_/g, " ")}
                          </span>
                          <p className="text-xs font-semibold text-[#141312] truncate">
                            {edge.toExperience.title}
                          </p>
                          <p className="text-[11px] text-[#5A544C] line-clamp-2">{edge.reason}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
