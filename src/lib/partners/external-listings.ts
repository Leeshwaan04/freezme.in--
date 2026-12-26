/**
 * Where an experience can be booked outside Freezme.
 *
 * Freezme sends visitors to the experience's REAL listing on a booking site. Every URL here was
 * found on that site (never built from a pattern) and checked on the date given. An experience
 * with no listing here and no slots from a verified venue is not shown anywhere on the site
 * (see listedExperienceWhere in ./listed.ts). Safe to import in the browser.
 */
export type ExternalPlatform = "BOOKMYSHOW" | "DISTRICT" | "SORTMYSCENE" | "MAKEMYTRIP" | "VENUE";

export interface ExternalListing {
  platform: ExternalPlatform;
  url: string;
  /** What the page is, e.g. "The Habitat venue page (upcoming shows)" */
  label: string;
  /** ISO date the link was last opened and confirmed */
  checkedOn: string;
}

export const PLATFORM_NAMES: Record<ExternalPlatform, string> = {
  BOOKMYSHOW: "BookMyShow",
  DISTRICT: "District",
  SORTMYSCENE: "SortMyScene",
  MAKEMYTRIP: "MakeMyTrip",
  VENUE: "the venue's website",
};

/** Keyed by freezmeId, the catalog's stable id. */
const LISTINGS: Record<string, ExternalListing[]> = {
  // Subko Mary Lodge, Bandra West: District's table booking page (address matches)
  "FRZ-MUM-101": [
    {
      platform: "DISTRICT",
      url: "https://www.district.in/dining/mumbai/subko-mary-lodge-reclamation-bandra-west",
      label: "Subko Mary Lodge: book a table",
      checkedOn: "2026-12-26",
    },
  ],
  // The Habitat, Khar West: District venue page (upcoming shows) and the venue's own site,
  // which lists its shows and sells tickets through BookMyShow
  "FRZ-MUM-102": [
    {
      platform: "DISTRICT",
      url: "https://www.district.in/events/the-habitat-khar-west-mumbai/venue-guide",
      label: "The Habitat: upcoming shows and tickets",
      checkedOn: "2026-12-26",
    },
    {
      platform: "VENUE",
      url: "https://indiehabitat.com",
      label: "The Habitat's own website: what's on",
      checkedOn: "2026-12-26",
    },
  ],
  // AER, Four Seasons Hotel Mumbai, Worli: District's table booking page
  "FRZ-MUM-103": [
    {
      platform: "DISTRICT",
      url: "https://www.district.in/dining/mumbai/aer-four-seasons-worli",
      label: "AER, Four Seasons Worli: book a table",
      checkedOn: "2026-12-26",
    },
  ],
  // Smaaash Utopia City, Lower Parel: Smaaash's own booking site (go-karting).
  // Re-check: Smaaash Mumbai is partly closed for renovation from 16 Dec 2026; karting stays open.
  "FRZ-MUM-105": [
    {
      platform: "VENUE",
      url: "https://bookings.gosmaaash.com/offers/mumbai",
      label: "Smaaash Mumbai: go-karting booking",
      checkedOn: "2026-12-26",
    },
  ],
  // Maison INOX, Jio World Plaza BKC: PVR INOX's own showtimes page (cinema id 265).
  // Re-check: the "kings-" prefix in the path is a film promotion and may change.
  "FRZ-MUM-107": [
    {
      platform: "VENUE",
      url: "https://www.pvrinox.com/cinemasessions/Mumbai-All/kings-maison-inox-jio-world-plaza-bkc-mumbai/265",
      label: "Maison INOX Jio World Plaza: showtimes and tickets",
      checkedOn: "2026-12-26",
    },
  ],
};

export function externalListingsFor(freezmeId: string): ExternalListing[] {
  return LISTINGS[freezmeId] ?? [];
}

export const LINKED_FREEZME_IDS: string[] = Object.keys(LISTINGS).filter((id) => LISTINGS[id].length > 0);

/** "Book on BookMyShow", "Book on the venue's website" */
export function bookOnLabel(listing: ExternalListing): string {
  return `Book on ${PLATFORM_NAMES[listing.platform]}`;
}

/** Curated plans are shown only while at least two of their stops can be booked. */
export const MIN_LISTED_STOPS = 2;
