export interface MumbaiGuideDefinition {
  slug: string;
  h1: string;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  intro: string;
  conciergePrompt: string;
  keywords: string[];
  discoverFilter: {
    mood?: string;
    neighborhood?: string;
    maxBudgetInr?: number;
    category?: string;
  };
  onlyOpenTables?: boolean;
}

export const MUMBAI_GUIDES: MumbaiGuideDefinition[] = [
  {
    slug: "date-night",
    h1: "Best Date Night Experiences & Rooftop Plans in Mumbai",
    metaTitle: "Best Date Night Ideas & Rooftop Plans in Mumbai",
    metaDescription:
      "Discover candlelit Worli rooftops, Bandra craft coffee tastings, underground comedy rooms, and vinyl listening bars curated into one bookable Mumbai date plan.",
    eyebrow: "Mumbai Intent Guide · Couples & Evenings",
    intro:
      "Skip restaurant-blog guesswork. Pair Bandra single-estate coffee, prime Khar comedy, and Arabian Sea rooftop dining into one timed evening under your budget.",
    conciergePrompt: "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000",
    keywords: [
      "date night mumbai",
      "romantic rooftop dining mumbai",
      "couple activities mumbai",
      "bandra date ideas",
    ],
    discoverFilter: { mood: "date-night" },
  },
  {
    slug: "fun-with-friends",
    h1: "Fun Things to Do With Friends in Mumbai This Weekend",
    metaTitle: "Fun Group Activities & Things to Do With Friends in Mumbai",
    metaDescription:
      "From Lower Parel electric go-karting and Colaba escape rooms to Bandra floodlit padel and warehouse concerts — plan and vote with friends on Freezme.",
    eyebrow: "Mumbai Intent Guide · Crews & Birthdays",
    intro:
      "End WhatsApp group-chat indecision. Shortlist high-energy Mumbai group spots, compare live partner fees, split per-person budgets, and vote together.",
    conciergePrompt: "Plan a birthday celebration for 6 friends in Bandra under ₹8,000",
    keywords: [
      "things to do with friends in mumbai",
      "group activities mumbai",
      "birthday outing ideas mumbai",
      "go karting lower parel",
    ],
    discoverFilter: { mood: "fun-with-friends" },
  },
  {
    slug: "solo-meetups",
    h1: "Going Solo in Mumbai? Open Social Tables & Group Meetups",
    metaTitle: "Solo Meetups & Open Social Tables in Mumbai",
    metaDescription:
      "Don't stay home alone this weekend. Join vetted, public-venue Open Social Tables in Bandra, Lower Parel, and Colaba for coffee tastings, karting, and sunrise kayaking.",
    eyebrow: "Mumbai Social Guide · Meet New People",
    intro:
      "New to Mumbai or tired of weekends scrolling at home? Claim a seat at small-group 6–8 person Open Tables hosted around shared activities—zero awkward small talk.",
    conciergePrompt: "Find something exciting in Mumbai under ₹2,000 this Saturday",
    keywords: [
      "meetups in mumbai",
      "solo activities mumbai",
      "make friends in mumbai",
      "weekend social clubs mumbai",
    ],
    discoverFilter: {},
    onlyOpenTables: true,
  },
  {
    slug: "bandra-west",
    h1: "Top Experiences, Cafes, Comedy & Nightlife in Bandra West",
    metaTitle: "Best Things to Do in Bandra West, Mumbai",
    metaDescription:
      "Explore Pali Hill craft coffee tastings, Khar comedy clubs, Carter Road padel courts, and BKC luxury cinema with live supplier fee comparison.",
    eyebrow: "Mumbai Hub Guide · Bandra & Khar",
    intro:
      "Walkable backlanes, late-night comedy, specialty roasters, and floodlit racquet courts—clustered within 3 km in Bandra West and Khar.",
    conciergePrompt: "Plan a Bandra evening for 2 under ₹4,000",
    keywords: ["things to do in bandra", "bandra west cafes", "khar comedy club", "bandra nightlife"],
    discoverFilter: { neighborhood: "Bandra West" },
  },
  {
    slug: "lower-parel",
    h1: "Go-Karting, Rooftops & Nightlife in Lower Parel & Worli",
    metaTitle: "Things to Do in Lower Parel & Worli, Mumbai",
    metaDescription:
      "Book electric rooftop go-karting at Kamala Mills, sea-facing Worli candlelight suppers, and weekend plans in South-Central Mumbai.",
    eyebrow: "Mumbai Hub Guide · Lower Parel & Worli",
    intro:
      "Where mill-compound adrenaline meets 34th-floor Arabian Sea skyline dining—built for after-work teams and Saturday night crews.",
    conciergePrompt: "Karting and rooftop dinner near Lower Parel for 4 friends under ₹9,000",
    keywords: ["lower parel activities", "kamala mills karting", "worli rooftop restaurants"],
    discoverFilter: { neighborhood: "Lower Parel" },
  },
  {
    slug: "colaba-kala-ghoda",
    h1: "Sunrise Kayaking, Pottery & Heritage Plans in Colaba & Kala Ghoda",
    metaTitle: "Things to Do in Colaba & Kala Ghoda, South Mumbai",
    metaDescription:
      "Paddle at sunrise off Apollo Bunder, try wheel pottery in Kala Ghoda, crack escape rooms, and book heritage weekend stays in South Mumbai.",
    eyebrow: "Mumbai Hub Guide · South Mumbai",
    intro:
      "Morning sea breezes, 1920s Fort art studios, tactile escape chambers, and heritage courtyard stays across Colaba and Kala Ghoda.",
    conciergePrompt: "Relaxing Sunday in Colaba and Kala Ghoda for 2 under ₹4,500",
    keywords: ["things to do in colaba", "kala ghoda workshops", "kayaking in mumbai"],
    discoverFilter: { neighborhood: "Colaba" },
  },
  {
    slug: "under-2000",
    h1: "Exciting Things to Do in Mumbai Under ₹2,000",
    metaTitle: "Best Budget Experiences in Mumbai Under ₹2,000",
    metaDescription:
      "High-value Mumbai comedy shows, padel courts, craft coffee flights, escape rooms, and electric karting heats with transparent convenience fees under ₹2,000.",
    eyebrow: "Mumbai Budget Guide · Best Value",
    intro:
      "Great weekends don't require ₹10,000 tabs. Compare Direct Merchant zero-fee slots against ticketing apps to keep your entire outing under ₹2,000.",
    conciergePrompt: "Find something exciting in Mumbai under ₹2,000 this Saturday",
    keywords: [
      "things to do in mumbai under 2000",
      "affordable date ideas mumbai",
      "budget weekend plans mumbai",
    ],
    discoverFilter: { maxBudgetInr: 2000 },
  },
  {
    slug: "this-weekend",
    h1: "Things to Do in Mumbai This Weekend — Curated Plans & Live Slots",
    metaTitle: "Things to Do in Mumbai This Weekend | Freezme",
    metaDescription:
      "Browse live verified Mumbai events, concerts, rooftop dining, movies, sports, and adventure slots this weekend—all compared in one unified search.",
    eyebrow: "Mumbai Weekend Dispatch · Live Inventory",
    intro:
      "Every weekend plan across Mumbai—Movies, Live Comedy, Concerts, Dining, Sports, and Coastal Adventures—normalized into one unified view.",
    conciergePrompt: "Build a complete Saturday Mumbai plan for 2 under ₹5,000",
    keywords: [
      "things to do in mumbai this weekend",
      "mumbai weekend events",
      "mumbai live comedy and concerts",
    ],
    discoverFilter: {},
  },
];

export function getMumbaiGuide(slug: string): MumbaiGuideDefinition | undefined {
  return MUMBAI_GUIDES.find((g) => g.slug === slug);
}
