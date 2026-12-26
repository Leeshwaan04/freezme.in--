/**
 * Wording for the catalog experiences that are real, bookable venues.
 *
 * The first catalog was written before any venue was checked, and parts of it were invented
 * (a "cacao tasting", a "candlelight supper", "F1 telemetry"). These five experiences link out to
 * their real listings (src/lib/partners/external-listings.ts), so their text must describe only
 * what was checked on those listings or the venue's own site on 26 Dec 2026. Keep it that way:
 * no claims about menus, seat counts, show line-ups or prices that the listing doesn't show.
 *
 * Used by prisma/seed.ts (local) and scripts/apply-real-venue-content.ts (production).
 */

export interface RealVenueContent {
  title: string;
  subtitle: string;
  description: string;
  subcategory: string;
  neighborhood: string;
  address: string;
  vibeKeywords: string[];
}

export const REAL_VENUE_CONTENT: Record<string, RealVenueContent> = {
  "FRZ-MUM-101": {
    title: "Subko Mary Lodge, Bandra West",
    subtitle: "Coffee and bakes at Subko's café in Ranwar, Bandra",
    description:
      "Subko's café at Mary Lodge in Ranwar, Bandra West. Book a table on District, where the café's menu, prices and opening hours are listed.",
    subcategory: "Café",
    neighborhood: "Bandra West",
    address: "21A Ground Floor, Mary Lodge, Ranwar, Chapel Rd, Bandra West, Mumbai 400050",
    vibeKeywords: ["coffee", "cafe", "bakery", "bandra", "afternoon", "family"],
  },
  "FRZ-MUM-102": {
    title: "Live comedy at The Habitat, Khar",
    subtitle: "Stand-up and live shows at Khar West's comedy and music café",
    description:
      "The Habitat is a comedy and music café in Khar West that puts on stand-up and other live shows. See what's on and book tickets on District or on The Habitat's own website; line-ups, show times and prices are listed there.",
    subcategory: "Comedy Show",
    neighborhood: "Khar West",
    address: "1st Floor, Hotel Unicontinental, 3rd Rd, Khar West, Mumbai 400052",
    vibeKeywords: ["comedy", "standup", "laugh", "bandra", "khar", "live", "evening"],
  },
  "FRZ-MUM-103": {
    title: "AER rooftop bar, Four Seasons Worli",
    subtitle: "The rooftop bar and lounge at Four Seasons Hotel Mumbai",
    description:
      "AER is the rooftop bar and lounge at the Four Seasons Hotel in Worli, open from 5 PM. Book a table on District, where the menu and prices are listed.",
    subcategory: "Rooftop Bar",
    neighborhood: "Worli",
    address: "Four Seasons Hotel, 1/136 Dr E Moses Rd, Worli, Mumbai 400018",
    vibeKeywords: ["rooftop", "bar", "cocktails", "worli", "evening", "sea view"],
  },
  "FRZ-MUM-105": {
    title: "Go-karting at Smaaash, Lower Parel",
    subtitle: "Karting at Smaaash Utopia City in Kamala Mills",
    description:
      "Go-karting at Smaaash Utopia City in the Kamala Mills compound, Lower Parel. Book on Smaaash's own site, which shows current times, prices and group options.",
    subcategory: "Go-Karting & Racing",
    neighborhood: "Lower Parel",
    address:
      "Smaaash Utopia City, Gate 4, Trade View Bldg, Kamala Mills, Pandurang Budhkar Marg, Lower Parel, Mumbai 400013",
    vibeKeywords: ["karting", "racing", "exciting", "friends", "adrenaline", "birthday"],
  },
  "FRZ-MUM-107": {
    title: "Maison INOX, Jio World Plaza BKC",
    subtitle: "PVR INOX's premium cinema at Jio World Plaza, Bandra Kurla Complex",
    description:
      "A premium PVR INOX cinema on the 3rd floor of Jio World Plaza in BKC. Showtimes, screen formats and ticket prices are on PVR INOX's own page, where you book.",
    subcategory: "Premium Cinema",
    neighborhood: "BKC",
    address: "3rd Floor, Jio World Plaza, G Block, Bandra Kurla Complex, Bandra East, Mumbai 400051",
    vibeKeywords: ["movie", "cinema", "film", "family", "bkc", "bandra"],
  },
};

/** Pairing reasons between the real venues, keyed "from>to" by freezmeId. */
export const REAL_EDGE_REASONS: Record<string, string> = {
  "FRZ-MUM-101>FRZ-MUM-102": "Coffee in Ranwar, then a short ride to Khar West for a show",
  "FRZ-MUM-102>FRZ-MUM-103": "After the show, drinks at a rooftop bar in Worli",
};

/** Curated plans built only from the real venues, keyed by slug. Stops keyed by stepOrder. */
export const REAL_ITINERARY_CONTENT: Record<
  string,
  {
    title: string;
    summary: string;
    /** The request the plan answers, shown in the planner (optional: left alone when absent) */
    prompt?: string;
    stops: Record<number, { roleLabel: string; rationale: string }>;
  }
> = {
  "saturday-bandra-date-night-under-5000": {
    title: "Your Saturday in Mumbai: Coffee, Comedy & Rooftop Drinks",
    prompt: "Saturday evening out in Mumbai for two, budget ₹5,000",
    summary:
      "Coffee at Subko in Bandra, a show at The Habitat in Khar, then drinks at AER, the Four Seasons rooftop bar in Worli.",
    stops: {
      1: { roleLabel: "Coffee", rationale: "Start slow with coffee and bakes at Subko's Mary Lodge café." },
      2: { roleLabel: "Comedy show", rationale: "A short ride to Khar West for a live show at The Habitat." },
      3: { roleLabel: "Rooftop drinks", rationale: "Finish at AER, the rooftop bar at the Four Seasons in Worli." },
    },
  },
  "friends-karting-comedy-lower-parel-weekend": {
    title: "Saturday with Friends: Karting & Comedy",
    summary:
      "Go-karting at Smaaash in Lower Parel, then a live comedy show at The Habitat in Khar West.",
    stops: {
      1: { roleLabel: "Go-karting", rationale: "Race each other on the karting track at Smaaash, Kamala Mills." },
      2: { roleLabel: "Comedy show", rationale: "Head to Khar West for a live show at The Habitat." },
    },
  },
};
