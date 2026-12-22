export interface MumbaiGuideFaq {
  question: string;
  answer: string;
}

export type MumbaiGuideGroup = "Intent" | "Neighborhood" | "Category & Budget";

export interface MumbaiGuideDefinition {
  slug: string;
  group: MumbaiGuideGroup;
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
    partySize?: number;
    category?: string;
    q?: string;
  };
  onlyOpenTables?: boolean;
  faqs: MumbaiGuideFaq[];
}

export const MUMBAI_GUIDES: MumbaiGuideDefinition[] = [
  // === INTENT & OCCASIONS ===
  {
    slug: "date-night",
    group: "Intent",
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
    discoverFilter: { mood: "date-night", partySize: 2 },
    faqs: [
      {
        question: "How much does a complete Mumbai date night cost on Freezme?",
        answer:
          "Date night experiences in Bandra, Worli, and Kala Ghoda typically range from ₹450/person for specialty coffee flights to ₹1,850/person for skyline rooftop dining. Most 3-stop AI itineraries fit cleanly inside ₹3,500–₹5,000 for two.",
      },
      {
        question: "Can I compare partner convenience fees before booking?",
        answer:
          "Yes. Every Mumbai venue page compares live pricing across BookMyShow, District, and zero-fee Direct Merchant slots side by side.",
      },
    ],
  },
  {
    slug: "fun-with-friends",
    group: "Intent",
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
    discoverFilter: { mood: "fun-with-friends", partySize: 4 },
    faqs: [
      {
        question: "How do groups decide without endless WhatsApp polls?",
        answer:
          "Click Launch Group Plan from any Freezme shortlist to open a shareable live voting room where friends cast LOVE (+2), UP (+1), or VETO (-2) votes and track exact per-person cost.",
      },
      {
        question: "Which Mumbai activities work best for 4–8 friends?",
        answer:
          "Lower Parel electric karting, Colaba escape rooms, Bandra floodlit padel, Powai craft bowling, and Khar stand-up comedy all support groups up to 8–10 guests.",
      },
    ],
  },
  {
    slug: "solo-meetups",
    group: "Intent",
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
    discoverFilter: { partySize: 1 },
    onlyOpenTables: true,
    faqs: [
      {
        question: "Are Freezme Open Social Tables safe for solo attendees?",
        answer:
          "Yes. Every Open Table follows the Freezme Social Safety Charter: strictly hosted at verified commercial Mumbai venues (cafes, clubs, marinas), never private residences, with small 6–8 seat rosters.",
      },
      {
        question: "Do I need a group to join an Open Table?",
        answer:
          "No—Open Social Tables are built specifically for solo explorers and people new to Mumbai to reserve a single seat alongside friendly locals.",
      },
    ],
  },
  {
    slug: "this-weekend",
    group: "Intent",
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
    faqs: [
      {
        question: "What makes Freezme different from browsing BookMyShow or District directly?",
        answer:
          "Instead of hunting across five separate apps by category, Freezme starts from your mood, group size, and budget, compares participating supplier fees in one view, and strings stops into a timed weekend plan.",
      },
      {
        question: "Are live weekend ticket prices guaranteed?",
        answer:
          "Slots badged Live Verified reflect active partner availability feeds with transparent convenience fees and hold expiry rules before checkout.",
      },
    ],
  },
  {
    slug: "relax-and-unwind",
    group: "Intent",
    h1: "Relaxing Spas, Vinyl Lounges & Slow Experiences in Mumbai",
    metaTitle: "Relaxing Spas, Pottery & Slow Weekend Plans in Mumbai",
    metaDescription:
      "Unwind with Juhu botanical sound baths, Kala Ghoda wheel pottery, heritage vinyl jazz bars, and slow weekend coastal escapes around Mumbai.",
    eyebrow: "Mumbai Intent Guide · Wellness & Slow Living",
    intro:
      "Reset from Mumbai traffic without leaving the city limits: sound healing sanctuaries, tactile clay workshops, vinyl listening rooms, and misty hillside villas.",
    conciergePrompt: "Slow Sunday spa and vinyl listening in Juhu under ₹4,500",
    keywords: [
      "relaxing things to do in mumbai",
      "botanical spa juhu",
      "sunday unwind plans mumbai",
    ],
    discoverFilter: { mood: "relax-unwind" },
    faqs: [
      {
        question: "Where can I book relaxing Sunday activities in Mumbai?",
        answer:
          "Top picks include Juhu botanical sound healing spas, Kala Ghoda wheel pottery & wine sessions, Subko heritage tastings, and Santacruz vinyl jazz rooms.",
      },
    ],
  },
  {
    slug: "adventure-activities",
    group: "Intent",
    h1: "Adventure Activities, Karting, Kayaking & Escape Rooms in Mumbai",
    metaTitle: "Adventure & Outdoor Activities in Mumbai | Freezme",
    metaDescription:
      "Go sunrise kayaking off Colaba, race electric go-karts at Lower Parel, crack Bandra escape rooms, or play floodlit rooftop padel in Mumbai.",
    eyebrow: "Mumbai Intent Guide · Adrenaline & Outdoors",
    intro:
      "When 'we are bored' hits on a Saturday afternoon, pick high-energy indoor and coastal Mumbai challenges with live slot checks.",
    conciergePrompt: "We are bored, find exciting adventure activities in Mumbai under ₹2,000",
    keywords: [
      "adventure activities in mumbai",
      "kayaking mumbai sunrise",
      "escape rooms bandra colaba",
    ],
    discoverFilter: { mood: "adventure", partySize: 2 },
    faqs: [
      {
        question: "What outdoor adventure experiences run near South Mumbai?",
        answer:
          "Mandwa & Apollo Bunder sunrise sea kayaking launches early mornings off Colaba with beginner-friendly guides and shore Irani chai.",
      },
    ],
  },
  {
    slug: "birthday-outings",
    group: "Intent",
    h1: "Best Birthday Party & Celebration Places in Mumbai",
    metaTitle: "Unique Birthday Celebration Ideas & Group Outings in Mumbai",
    metaDescription:
      "Celebrate birthdays in Mumbai with private karting heats, boutique bowling lanes, warehouse concerts, escape games, and group voting links.",
    eyebrow: "Mumbai Intent Guide · Birthdays & Milestones",
    intro:
      "Skip generic dinner reservations—combine an interactive icebreaker activity with late-night comedy or dining and let your crew vote before locking seats.",
    conciergePrompt: "Plan a birthday celebration for 6 friends in Mumbai under ₹9,000",
    keywords: [
      "birthday celebration places in mumbai",
      "birthday activities for adults mumbai",
      "group party venues bandra parel",
    ],
    discoverFilter: { mood: "fun-with-friends", partySize: 6 },
    faqs: [
      {
        question: "Can Freezme estimate total birthday cost before booking?",
        answer:
          "Yes—every Group Plan room calculates per-person cost vs total crew pot in real time so nobody gets surprised by the final split.",
      },
    ],
  },
  {
    slug: "rainy-day-indoor",
    group: "Intent",
    h1: "Best Indoor & Monsoon-Safe Things to Do in Mumbai",
    metaTitle: "Indoor Activities & Rainy Day Plans in Mumbai | Freezme",
    metaDescription:
      "Stay dry during Mumbai rains with luxury director's cut cinema, underground comedy rooms, escape rooms, wheel pottery, and indoor craft bowling.",
    eyebrow: "Mumbai Weather Guide · Indoor Picks",
    intro:
      "Traffic + downpour shouldn't ruin your evening. Every pick in this indoor collection is sheltered, timed cleanly, and close to Mumbai's main hubs.",
    conciergePrompt: "Indoor Saturday evening in Mumbai with comedy and coffee under ₹3,000",
    keywords: [
      "indoor activities in mumbai",
      "monsoon things to do mumbai",
      "rainy day date ideas mumbai",
    ],
    discoverFilter: { q: "comedy cinema pottery escape bowling" },
    faqs: [
      {
        question: "Which Mumbai experiences work even during heavy monsoon rain?",
        answer:
          "The Habitat comedy shows, Maison INOX luxury cinema, Kala Ghoda pottery studios, Colaba mystery escape rooms, and Powai indoor bowling all run indoors year-round.",
      },
    ],
  },

  // === NEIGHBORHOODS ===
  {
    slug: "bandra-west",
    group: "Neighborhood",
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
    faqs: [
      {
        question: "What can I do within walking distance in Bandra West & Khar?",
        answer:
          "You can easily combine afternoon coffee flights in Pali Hill with sunset padel near Carter Road and a 9 PM comedy showcase in Khar within a 2–3 km radius.",
      },
    ],
  },
  {
    slug: "lower-parel",
    group: "Neighborhood",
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
    faqs: [
      {
        question: "Are go-karting and rooftop dining close together in Lower Parel?",
        answer:
          "Yes—Lower Parel mill-compound racing and Worli skyline rooftops sit within 10–15 minutes of each other, ideal for an early-evening heat followed by dinner.",
      },
    ],
  },
  {
    slug: "colaba-kala-ghoda",
    group: "Neighborhood",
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
    faqs: [
      {
        question: "What are the best morning-to-evening South Mumbai plans?",
        answer:
          "Start at 6:30 AM with sunrise sea kayaking off Apollo Bunder, grab Irani chai nearby, and transition to wheel pottery or heritage stays around Kala Ghoda & Colaba.",
      },
    ],
  },
  {
    slug: "juhu",
    group: "Neighborhood",
    h1: "Spas, Vinyl Jazz Lounges & Coastal Evenings in Juhu",
    metaTitle: "Best Things to Do in Juhu & Santacruz, Mumbai",
    metaDescription:
      "Discover tranquil botanical spas, intimate vinyl jazz listening bars, and golden-hour beachside experiences across Juhu and Santacruz.",
    eyebrow: "Mumbai Hub Guide · Juhu & Santacruz",
    intro:
      "Palm-fringed quiet luxury: escape city rush in Juhu sanctuaries and warm analog Hi-Fi jazz lounges without trekking south.",
    conciergePrompt: "Relaxing Juhu spa and evening jazz supper for 2 under ₹5,500",
    keywords: ["things to do in juhu", "juhu spa", "jazz club santacruz juhu"],
    discoverFilter: { neighborhood: "Juhu" },
    faqs: [
      {
        question: "Is Juhu good for quiet date nights?",
        answer:
          "Yes—Juhu and neighboring Santacruz specialize in low-decibel botanical wellness studios, vinyl jazz rooms, and coastal evening spots.",
      },
    ],
  },
  {
    slug: "andheri-west",
    group: "Neighborhood",
    h1: "Live Indie Concerts, Nightlife & Group Gigs in Andheri West",
    metaTitle: "Concerts, Gigs & Things to Do in Andheri West, Mumbai",
    metaDescription:
      "Find live indie concerts, warehouse sound nights, and vibrant western-suburb group outings in Andheri West and Versova.",
    eyebrow: "Mumbai Hub Guide · Andheri & Versova",
    intro:
      "Home to Mumbai's indie warehouse circuit, late-night rehearsal rooms, and western-suburb creative meetups.",
    conciergePrompt: "Indie live concert and dinner for 4 friends in Andheri West under ₹6,000",
    keywords: ["andheri west nightlife", "mumbai indie concerts", "things to do in versova"],
    discoverFilter: { neighborhood: "Andheri West" },
    faqs: [
      {
        question: "What live events happen around Andheri West?",
        answer:
          "Andheri West hosts rotating indie music showcases, electronic warehouse gigs, and creative community nights easily paired with Bandra/Juhu stops.",
      },
    ],
  },
  {
    slug: "powai",
    group: "Neighborhood",
    h1: "Bowling, Lakeside Games & Crew Hangouts in Powai",
    metaTitle: "Things to Do in Powai & Central Suburbs, Mumbai",
    metaDescription:
      "Book craft bowling lanes, arcade challenges, and Central Mumbai lakeside weekend hangouts in Powai.",
    eyebrow: "Mumbai Hub Guide · Powai Lake",
    intro:
      "No SoBo or Bandra commute required—compare Powai bowling, arcade lanes, and team-friendly group packages across Central Mumbai.",
    conciergePrompt: "Fun group bowling night in Powai for 4 friends under ₹4,000",
    keywords: ["things to do in powai", "bowling in powai", "powai weekend outings"],
    discoverFilter: { neighborhood: "Powai" },
    faqs: [
      {
        question: "What group hangout spots are available in Powai?",
        answer:
          "Powai Lakeside craft bowling and arcade arenas make effortless evening plans for college crews, startup teams, and families.",
      },
    ],
  },
  {
    slug: "worli",
    group: "Neighborhood",
    h1: "Sea-Facing Rooftops & Upscale Date Plans in Worli",
    metaTitle: "Best Rooftop Dining & Sunset Spots in Worli, Mumbai",
    metaDescription:
      "Reserve Arabian Sea skyline tables, sunset cocktails, and adjacent Lower Parel activities in Worli, Mumbai.",
    eyebrow: "Mumbai Hub Guide · Worli Sea Face",
    intro:
      "Dramatic Bandra-Worli Sea Link views, elevated twilight supper reservations, and instant adjacency to Lower Parel's entertainment mill zone.",
    conciergePrompt: "Sunset rooftop supper in Worli for 2 under ₹5,000",
    keywords: ["worli rooftop dining", "places to visit in worli", "romantic restaurants worli"],
    discoverFilter: { neighborhood: "Worli" },
    faqs: [
      {
        question: "What pairs well before rooftop dinner in Worli?",
        answer:
          "Freezme's Experience Graph pairs early-evening go-karting in Lower Parel or Kala Ghoda galleries with twilight skyline seating in Worli.",
      },
    ],
  },
  {
    slug: "kala-ghoda",
    group: "Neighborhood",
    h1: "Wheel Pottery, Heritage Galleries & Creative Cafes in Kala Ghoda",
    metaTitle: "Art Workshops, Pottery & Cafes in Kala Ghoda, Mumbai",
    metaDescription:
      "Hand-build ceramics, sip wine at tactile art workshops, and explore heritage South Mumbai culture in Kala Ghoda.",
    eyebrow: "Mumbai Hub Guide · Art District",
    intro:
      "Cobblestoned Fort architecture hosting weekend pottery wheels, intimate wine pairings, and walking-distance South Mumbai cultural stops.",
    conciergePrompt: "Pottery workshop and coastal walk in Kala Ghoda for 2 under ₹3,500",
    keywords: ["kala ghoda workshops", "pottery classes mumbai", "things to do in fort mumbai"],
    discoverFilter: { neighborhood: "Kala Ghoda" },
    faqs: [
      {
        question: "Are Kala Ghoda pottery workshops beginner-friendly?",
        answer:
          "Yes—all materials, wheel coaching, and kiln finishing notes are included for first-timers and couples.",
      },
    ],
  },

  // === CATEGORY & BUDGET ===
  {
    slug: "under-2000",
    group: "Category & Budget",
    h1: "Exciting Things to Do in Mumbai Under ₹2,000",
    metaTitle: "Best Budget Experiences in Mumbai Under ₹2,000",
    metaDescription:
      "High-value Mumbai comedy shows, padel courts, craft coffee flights, escape rooms, and electric karting heats with transparent convenience fees under ₹2,000.",
    eyebrow: "Mumbai Budget Guide · Under ₹2,000/pp",
    intro:
      "Great weekends don't require ₹10,000 tabs. Compare Direct Merchant zero-fee slots against ticketing apps to keep your outing under ₹2,000 per person.",
    conciergePrompt: "Find something exciting in Mumbai under ₹2,000 this Saturday",
    keywords: [
      "things to do in mumbai under 2000",
      "affordable date ideas mumbai",
      "budget weekend plans mumbai",
    ],
    discoverFilter: { maxBudgetInr: 2000, partySize: 1 },
    faqs: [
      {
        question: "What can I experience in Mumbai for under ₹2,000?",
        answer:
          "Specialty coffee flights, underground comedy nights, floodlit padel hours, sunrise kayaking, wheel pottery, bowling, and karting heats all sit comfortably under ₹2,000/person.",
      },
    ],
  },
  {
    slug: "under-1000",
    group: "Category & Budget",
    h1: "Top Things to Do in Mumbai Under ₹1,000 Per Person",
    metaTitle: "Best Experiences in Mumbai Under ₹1,000",
    metaDescription:
      "Discover wallet-friendly Bandra coffee tastings, comedy open mics, and padel sessions in Mumbai under ₹1,000 with zero hidden ticketing surprises.",
    eyebrow: "Mumbai Value Guide · Under ₹1,000/pp",
    intro:
      "Spontaneous weekday and weekend outings in Mumbai that cost less than a food-delivery binge—sorted by lowest live convenience fee.",
    conciergePrompt: "Spontaneous evening in Mumbai under ₹1,000",
    keywords: [
      "things to do in mumbai under 1000",
      "cheap weekend outings mumbai",
      "budget comedy coffee mumbai",
    ],
    discoverFilter: { maxBudgetInr: 1000, partySize: 1 },
    faqs: [
      {
        question: "Which experiences cost under ₹1,000 in Mumbai?",
        answer:
          "Subko single-origin coffee tastings, select stand-up comedy rooms, and shared-court Bandra padel hours regularly book under ₹1,000.",
      },
    ],
  },
  {
    slug: "comedy-shows-mumbai",
    group: "Category & Budget",
    h1: "Live Stand-Up Comedy Shows in Mumbai — Compare Tickets & Fees",
    metaTitle: "Best Stand-Up Comedy Shows in Mumbai | Freezme",
    metaDescription:
      "Compare live seat availability and convenience fees for Khar and Bandra stand-up comedy rooms across Direct Merchant, BookMyShow, and District feeds.",
    eyebrow: "Mumbai Category Guide · Comedy",
    intro:
      "Stop paying extra platform convenience fees on identical comedy lineups. Compare Direct zero-fee comedy tickets and pair with pre-show coffee nearby.",
    conciergePrompt: "Stand-up comedy and dinner in Bandra tonight under ₹3,000",
    keywords: ["comedy shows in mumbai", "the habitat khar tickets", "stand up comedy bandra"],
    discoverFilter: { category: "EVENTS", q: "comedy" },
    faqs: [
      {
        question: "Why compare suppliers for Mumbai comedy tickets on Freezme?",
        answer:
          "The exact same comedy showcase can carry ₹0 convenience fee via Direct Merchant vs ₹60–₹120+ per ticket via third-party ticketing portals.",
      },
    ],
  },
  {
    slug: "live-music-and-concerts",
    group: "Category & Budget",
    h1: "Live Music Nights, Vinyl Jazz & Concerts in Mumbai",
    metaTitle: "Live Music Nights, Jazz Bars & Concerts in Mumbai | Freezme",
    metaDescription:
      "Discover intimate Santacruz vinyl jazz rooms, Andheri indie warehouse concerts, and curated live music plans across Mumbai.",
    eyebrow: "Mumbai Category Guide · Live Music",
    intro:
      "From audiophile listening lounges to high-energy warehouse stages, explore live Mumbai music venues with transparent per-ticket pricing.",
    conciergePrompt: "Live jazz or indie music evening in Mumbai for 2 under ₹4,000",
    keywords: ["live music in mumbai", "jazz bar mumbai", "indie concerts andheri"],
    discoverFilter: { category: "EVENTS", q: "music jazz concert" },
    faqs: [
      {
        question: "Does Freezme list both intimate jazz rooms and large concerts?",
        answer:
          "Yes—you can filter across listening lounges in Juhu/Santacruz, comedy clubs in Khar, and live indie warehouse gigs in Andheri West.",
      },
    ],
  },
  {
    slug: "rooftop-dining-mumbai",
    group: "Category & Budget",
    h1: "Rooftop Dining, Craft Coffee Tastings & Food Experiences in Mumbai",
    metaTitle: "Best Rooftop Restaurants & Craft Coffee Experiences in Mumbai",
    metaDescription:
      "Book skyline rooftop suppers in Worli and artisanal coffee tastings in Pali Hill, Bandra—paired cleanly with post-dinner activities.",
    eyebrow: "Mumbai Category Guide · Dining & Coffee",
    intro:
      "Intent-led Mumbai food & beverage experiences—never just generic restaurant listings, always bookable with surrounding pre/post-dinner ideas.",
    conciergePrompt: "Craft coffee tasting and rooftop dinner in Mumbai for 2 under ₹5,000",
    keywords: ["rooftop restaurants in mumbai", "specialty coffee bandra", "date dining worli"],
    discoverFilter: { category: "DINING" },
    faqs: [
      {
        question: "Can dining reservations be bundled into a full Freezme evening?",
        answer:
          "Yes—Freezme recommends nearby comedy shows, walks, or vinyl lounges right before or after your dining slot.",
      },
    ],
  },
  {
    slug: "sports-and-padel",
    group: "Category & Budget",
    h1: "Padel Courts, Craft Bowling & Social Sports in Mumbai",
    metaTitle: "Padel Courts, Bowling & Group Sports in Mumbai | Freezme",
    metaDescription:
      "Reserve floodlit Bandra rooftop padel courts and Powai craft bowling lanes for groups and social meetups across Mumbai.",
    eyebrow: "Mumbai Category Guide · Sports & Social Games",
    intro:
      "Sweat first, socialize after: book floodlit urban sports courts and indoor bowling alleys with instant split pricing for 2–8 players.",
    conciergePrompt: "Padel game or bowling with 4 friends in Mumbai under ₹4,000",
    keywords: ["padel courts in mumbai", "bowling alleys mumbai", "social sports bandra powai"],
    discoverFilter: { category: "SPORTS" },
    faqs: [
      {
        question: "Do sports bookings include equipment rentals?",
        answer:
          "Individual venue cards list racket/shoe inclusions and slot rules transparently alongside live court pricing.",
      },
    ],
  },
  {
    slug: "luxury-cinema-mumbai",
    group: "Category & Budget",
    h1: "Luxury Recliners & Boutique Cinema Experiences in Mumbai",
    metaTitle: "Luxury Cinema & Director's Cut Screens in Mumbai | Freezme",
    metaDescription:
      "Compare recliner pricing and convenience fees for Bandra/BKC boutique cinemas and bundle pre-movie cafes in one evening plan.",
    eyebrow: "Mumbai Category Guide · Cinema",
    intro:
      "Upgrade Friday movie night beyond static seat maps—compare live exhibitor fees and chain nearby dessert or late-night bites automatically.",
    conciergePrompt: "Luxury movie night and dessert near Bandra for 2 under ₹4,000",
    keywords: ["luxury cinema mumbai", "maison inox bkc tickets", "movie date ideas bandra"],
    discoverFilter: { category: "MOVIES" },
    faqs: [
      {
        question: "Can Freezme plan dinner + movie together automatically?",
        answer:
          "Yes—tell the AI Concierge your budget and timing and it sequences pre-show coffee or post-show dining around live cinema showtimes.",
      },
    ],
  },
  {
    slug: "staycations-and-spas",
    group: "Category & Budget",
    h1: "Wellness Sanctuaries, Spas & Weekend Getaways Near Mumbai",
    metaTitle: "Luxury Spas & Weekend Stays Near Mumbai | Freezme",
    metaDescription:
      "Escape to coastal sound-healing spas in Juhu or boutique villa getaways near Mumbai with transparent pricing and flexible cancellation policies.",
    eyebrow: "Mumbai Category Guide · Stays & Wellness",
    intro:
      "Short weekend resets when you want full downtime—combining Juhu sanctuaries and easy drive-out escapes with vetted hospitality partners.",
    conciergePrompt: "Weekend wellness staycation near Mumbai for 2 under ₹10,000",
    keywords: ["weekend getaways near mumbai", "mumbai spa staycation", "mahabaleshwar villa escape"],
    discoverFilter: { category: "STAYS" },
    faqs: [
      {
        question: "What cancellation terms apply to Mumbai stays and spas?",
        answer:
          "Each stay or wellness listing displays its exact Freezme refund window (typically 24–48 hours prior) transparently before you reserve a hold.",
      },
    ],
  },

  // === COMBINATORIAL HUB x INTENT LANDERS ===
  {
    slug: "bandra-date-night",
    group: "Intent",
    h1: "Best Date Night Ideas in Bandra West & Khar (2026)",
    metaTitle: "Date Night Ideas in Bandra West & Khar, Mumbai",
    metaDescription:
      "Plan a Bandra date night pairing single-origin Pali Hill coffee tastings, underground Khar comedy, and boutique luxury screens under your budget.",
    eyebrow: "Bandra Couple Guide · Intent × Hub",
    intro:
      "Keep travel time under 10 minutes: Pali Hill cafes, Khar comedy rooms, Carter Road courts, and BKC boutique cinemas combined cleanly.",
    conciergePrompt: "Romantic date night in Bandra West for 2 under ₹4,500",
    keywords: ["bandra date night ideas", "couple cafes bandra west", "romantic evening khar"],
    discoverFilter: { neighborhood: "Bandra West", mood: "date-night", partySize: 2 },
    faqs: [
      {
        question: "What is an ideal Bandra date itinerary under ₹4,500?",
        answer:
          "Pair an afternoon craft coffee tasting in Pali Hill with an evening Khar stand-up showcase and late dessert along Bandra West.",
      },
    ],
  },
  {
    slug: "bandra-comedy",
    group: "Category & Budget",
    h1: "Stand-Up Comedy Clubs & Night Shows in Bandra & Khar",
    metaTitle: "Best Comedy Shows in Bandra & Khar, Mumbai",
    metaDescription:
      "Compare direct box-office vs aggregator convenience fees for Bandra and Khar underground stand-up comedy rooms tonight and this weekend.",
    eyebrow: "Bandra Hub Guide · Live Comedy",
    intro:
      "Skip inflated third-party convenience fees on Bandra & Khar stand-up rooms—compare Direct zero-fee tickets alongside BookMyShow and District.",
    conciergePrompt: "Comedy show and coffee in Bandra West for 2 under ₹2,500",
    keywords: ["comedy show bandra", "the habitat khar shows", "stand up comedy khar"],
    discoverFilter: { neighborhood: "Bandra West", category: "EVENTS" },
    faqs: [
      {
        question: "How early should we reach Khar & Bandra comedy venues?",
        answer:
          "Intimate 90-seat rooms open doors 20 minutes prior to showtime; booking via Freezme keeps both QR tickets and adjacent coffee stops synced.",
      },
    ],
  },
  {
    slug: "lower-parel-with-friends",
    group: "Intent",
    h1: "Best Group Outings & Activities With Friends in Lower Parel",
    metaTitle: "Things to Do With Friends in Lower Parel, Mumbai",
    metaDescription:
      "Race electric karts at Kamala Mills, split costs transparently, and vote on post-race hangout spots in Lower Parel & Worli.",
    eyebrow: "Lower Parel Crew Guide · Intent × Hub",
    intro:
      "High-energy group hangs around Lower Parel mill compounds—ideal for college squads, birthdays, and Friday post-office crews.",
    conciergePrompt: "Group activity and dinner in Lower Parel for 4 friends under ₹8,000",
    keywords: ["group outing lower parel", "kamala mills activities friends", "parel team outing"],
    discoverFilter: { neighborhood: "Lower Parel", partySize: 4 },
    faqs: [
      {
        question: "Can 4–8 friends vote before booking Lower Parel outings?",
        answer:
          "Yes—start a Freezme Group Plan room, share the link on WhatsApp, and track votes plus exact per-person share before locking heats.",
      },
    ],
  },
  {
    slug: "colaba-adventure",
    group: "Intent",
    h1: "Sunrise Kayaking, Escape Rooms & Adventures in Colaba",
    metaTitle: "Outdoor & Escape Adventure Ideas in Colaba, South Mumbai",
    metaDescription:
      "Paddle off Apollo Bunder at dawn or team up inside Colaba heist escape rooms with transparent live pricing.",
    eyebrow: "South Mumbai Adventure · Intent × Hub",
    intro:
      "Coastal mornings and adrenaline puzzles across Colaba—bookable solo via Open Social Tables or together with your crew.",
    conciergePrompt: "Adventure day in Colaba for 2 under ₹3,500",
    keywords: ["colaba kayaking", "colaba escape room", "adventure colaba mumbai"],
    discoverFilter: { neighborhood: "Colaba", mood: "adventure", partySize: 2 },
    faqs: [
      {
        question: "Can solo travelers join Colaba sea kayaking?",
        answer:
          "Yes—our Sunday Sunrise Sea Kayak & Irani Chai Open Table lets solo attendees reserve a single ₹1,000 seat safely at Apollo Bunder.",
      },
    ],
  },
  {
    slug: "mumbai-couples-under-5000",
    group: "Category & Budget",
    h1: "Best Couple Date Plans in Mumbai Under ₹5,000 Total",
    metaTitle: "Complete Mumbai Couple Date Ideas Under ₹5,000",
    metaDescription:
      "Curated multi-stop Mumbai date experiences under ₹2,500 per person—rooftop dining, vinyl jazz, boutique cinema, pottery, and specialty coffee.",
    eyebrow: "Mumbai Couple Value · Under ₹5,000 for Two",
    intro:
      "Every experience below fits comfortably inside ₹2,500/person—letting couples bundle two or three stops within ₹5,000 total.",
    conciergePrompt: "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000",
    keywords: ["date ideas mumbai under 5000", "couple outing mumbai budget", "affordable date mumbai"],
    discoverFilter: { mood: "date-night", maxBudgetInr: 5000, partySize: 2 },
    faqs: [
      {
        question: "Can I use coupon FREEZME200 on couple date bookings?",
        answer:
          "Yes—apply coupon code FREEZME200 at checkout for ₹200 off eligible bookings ₹999+.",
      },
    ],
  },
  {
    slug: "powai-team-outings",
    group: "Intent",
    h1: "Team Outings, Bowling & Group Hangouts in Powai, Mumbai",
    metaTitle: "Team Outings & Group Activities in Powai, Mumbai",
    metaDescription:
      "Plan startup team socials, birthday bowling tournaments, and lakeside group hangouts in Powai with group budget splits.",
    eyebrow: "Powai Group Guide · Teams & Crews",
    intro:
      "Built for Hiranandani / Powai startup teams and college groups seeking effortless evening games and transparent split costs.",
    conciergePrompt: "Corporate team bowling and social outing in Powai for 6 under ₹8,000",
    keywords: ["team outing powai", "corporate activities powai", "bowling powai mumbai"],
    discoverFilter: { neighborhood: "Powai", partySize: 4 },
    faqs: [
      {
        question: "Does Freezme support group sizes of 6 or more in Powai?",
        answer:
          "Yes—Powai craft bowling and arcade setups accommodate groups cleanly alongside group voting links.",
      },
    ],
  },
];

export function getMumbaiGuide(slug: string): MumbaiGuideDefinition | undefined {
  return MUMBAI_GUIDES.find((g) => g.slug === slug);
}
