"use client";

import { ArrowUpRight } from "lucide-react";
import {
  PLATFORM_NAMES,
  bookOnLabel,
  type ExternalListing,
} from "@/lib/partners/external-listings";

/** Log the click without delaying the new tab. */
function recordOutboundClick(listing: ExternalListing, freezmeId: string, placement: string) {
  try {
    const body = JSON.stringify({
      eventName: "OUTBOUND_BOOKING_CLICK",
      path: typeof window !== "undefined" ? window.location.pathname.slice(0, 180) : undefined,
      meta: { platform: listing.platform, freezmeId, placement },
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => undefined);
    }
  } catch {
    // Telemetry never blocks the visitor
  }
}

/** "BookMyShow or District" */
export function siteNames(listings: ExternalListing[]): string {
  return Array.from(new Set(listings.map((l) => PLATFORM_NAMES[l.platform]))).join(" or ");
}

const VARIANT_CLASSES = {
  primary:
    "inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B]",
  secondary:
    "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#141312] bg-white px-4 py-2.5 text-sm font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white",
  small:
    "inline-flex items-center justify-center gap-1 bg-[#D94E28] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B]",
  compact:
    "inline-flex items-center justify-center gap-1 rounded-lg border border-[#D94E28]/50 bg-white px-3 py-1.5 text-xs font-semibold text-[#D94E28] transition hover:bg-[#D94E28] hover:text-white",
} as const;

export function ExternalBookingLink({
  listing,
  freezmeId,
  placement,
  variant = "primary",
  className = "",
  label,
}: {
  listing: ExternalListing;
  freezmeId: string;
  /** Where on the site the link sits, for click counts: "detail", "card", "plan" … */
  placement: string;
  variant?: keyof typeof VARIANT_CLASSES;
  className?: string;
  label?: string;
}) {
  const text = label ?? bookOnLabel(listing);
  return (
    <a
      href={listing.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={(e) => {
        e.stopPropagation();
        recordOutboundClick(listing, freezmeId, placement);
      }}
      className={`${VARIANT_CLASSES[variant]} ${className}`}
      aria-label={`${text} (opens in a new tab)`}
    >
      {text}
      <ArrowUpRight
        className={variant === "compact" || variant === "small" ? "h-3.5 w-3.5" : "h-4 w-4"}
        aria-hidden
      />
    </a>
  );
}

/** The line every link-out carries, so nobody thinks Freezme is taking the payment. */
export function ExternalBookingNote({ listings }: { listings: ExternalListing[] }) {
  if (listings.length === 0) return null;
  return (
    <>
      You&apos;ll book and pay on {siteNames(listings)}. Prices, availability and refunds are set
      there.
    </>
  );
}
