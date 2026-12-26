import {
  AdapterType,
  BookingMethod,
  ExperienceCategory,
  GraphRelationType,
  PartnerStatus,
  PriceTier,
  SupplyStage,
} from "@prisma/client";
import { prisma } from "../src/lib/db";
import { REAL_EDGE_REASONS, REAL_ITINERARY_CONTENT, REAL_VENUE_CONTENT } from "./real-venues";

function assertSafeToSeed() {
  // This seed WIPES every table. It exists for local development and automated tests only.
  const url = process.env.DATABASE_URL ?? "";
  const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  if (!isLocal && process.env.FREEZME_ALLOW_DESTRUCTIVE_SEED !== "i-understand-this-wipes-the-database") {
    throw new Error("Refusing to seed: DATABASE_URL is not a local database. Seeding wipes all data.");
  }
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("Refusing to seed inside a production deployment.");
  }
}

async function main() {
  assertSafeToSeed();
  console.log("Seeding Freezme catalog (no demo users, no demo bookings, no fabricated social proof)...");

  // Clear existing data in dependency order for idempotent re-seeding
  await prisma.groupPlanParticipant.deleteMany();
  await prisma.groupPlanVote.deleteMany();
  await prisma.groupPlanItem.deleteMany();
  await prisma.groupPlan.deleteMany();
  await prisma.itineraryStop.deleteMany();
  await prisma.itinerary.deleteMany();
  await prisma.refundRecord.deleteMany();
  await prisma.paymentTransaction.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.passportLedger.deleteMany();
  await prisma.customerPreferenceProfile.deleteMany();
  await prisma.session.deleteMany();
  await prisma.liveInventorySlot.deleteMany();
  await prisma.experienceGraphEdge.deleteMany();
  await prisma.experienceCatalog.deleteMany();
  await prisma.user.deleteMany();
  await prisma.partnerIntegration.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.searchLog.deleteMany();
  await prisma.earlyAccessLead.deleteMany();

  // 1. Partner Integration Registry (Freezme Connect)
  const directPartner = await prisma.partnerIntegration.create({
    data: {
      code: "direct-merchant",
      name: "Freezme Direct Merchants",
      adapterType: AdapterType.DIRECT_MERCHANT,
      supplyStage: SupplyStage.STAGE_1_DIRECT,
      status: PartnerStatus.ACTIVE,
      supportsSearch: true,
      supportsAvailability: true,
      supportsPricing: true,
      supportsCreateBooking: true,
      supportsCancelBooking: false,
      commissionBps: 1400,
      avgLatencyMs: 42,
      config: { region: "Mumbai", settlementCycle: "T+2" },
    },
  });

  // 3. Coupons
  // Long-lived: the site advertises these codes. Check prod with scripts/check-coupons.ts.
  const couponExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  await prisma.coupon.createMany({
    data: [
      {
        code: "FREEZME200",
        title: "₹200 off your first Mumbai plan",
        discountType: "FLAT",
        discountValue: 200,
        maxDiscountInr: 200,
        minSpendInr: 999,
        isActive: true,
        expiresAt: couponExpiry,
      },
      {
        code: "MUMBAI15",
        title: "15% off Mumbai weekend experiences (up to ₹500)",
        discountType: "PERCENT",
        discountValue: 15,
        maxDiscountInr: 500,
        minSpendInr: 1500,
        isActive: true,
        expiresAt: couponExpiry,
      },
    ],
  });

  // 4. Canonical Catalog Experiences (Tier 1)
  const catalogSeeds = [
    {
      freezmeId: "FRZ-MUM-101",
      slug: "subko-pali-hill-tasting",
      title: "Subko Craft Coffee & Cacao Tasting",
      subtitle: "Single-estate pour-overs & warm sourdough viennoiserie in a heritage Bandra bungalow",
      description:
        "Begin your evening with an intimate barista-guided single-origin coffee flight and craft chocolate pairing set inside Pali Hill's restored courtyard.",
      category: ExperienceCategory.DINING,
      subcategory: "Coffee & Dessert",
      moodTags: ["date-night", "relax-unwind"],
      vibeKeywords: ["coffee", "cafe", "dessert", "bandra", "artisan", "afternoon", "family"],
      neighborhood: "Bandra West",
      address: "Mary Lodge, 21A Chapel Rd, Ranwar, Bandra West, Mumbai 400050",
      latitude: 19.0558,
      longitude: 72.8271,
      imageUrl: "/images/experiences/art-cafe.png",
      durationMinutes: 75,
      indicativePriceInr: 350,
      priceTier: PriceTier.BUDGET,
      minGroupSize: 1,
      maxGroupSize: 6,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "SUBKO-PALI-01",
    },
    {
      freezmeId: "FRZ-MUM-102",
      slug: "habitat-comedy-underground",
      title: "The Habitat Saturday Comedy Showcase",
      subtitle: "4 touring comics + surprise headliner in Mumbai's iconic underground comedy room",
      description:
        "Mumbai's sharpest 90-minute curated stand-up lineup in Khar-Bandra. Unfiltered sets, intimate 90-seat room, zero bad sightlines.",
      category: ExperienceCategory.EVENTS,
      subcategory: "Comedy Show",
      moodTags: ["date-night", "fun-with-friends"],
      vibeKeywords: ["comedy", "standup", "laugh", "bandra", "khar", "live", "evening"],
      neighborhood: "Bandra West",
      address: "1st Floor, Hotel Unicontinental, 3rd Rd, Khar West, Mumbai 400052",
      latitude: 19.0688,
      longitude: 72.8364,
      imageUrl: "/images/experiences/comedy-club.png",
      durationMinutes: 95,
      indicativePriceInr: 600,
      priceTier: PriceTier.BUDGET,
      minGroupSize: 1,
      maxGroupSize: 8,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "HAB-SAT-1900",
    },
    {
      freezmeId: "FRZ-MUM-103",
      slug: "aer-worli-rooftop-supper",
      title: "Skyline Rooftop Candlelight Supper",
      subtitle: "34th-floor Arabian Sea sunset views, small plates & botanical cocktails",
      description:
        "Reserved sea-facing deck seating with a curated two-course modern Indian & Mediterranean tasting menu and live sunset acoustics.",
      category: ExperienceCategory.DINING,
      subcategory: "Rooftop Dining",
      moodTags: ["date-night", "relax-unwind"],
      vibeKeywords: ["rooftop", "candlelight", "dinner", "sunset", "worli", "cocktails", "romantic"],
      neighborhood: "Worli",
      address: "34th Floor, Dr. E. Moses Rd, Worli, Mumbai 400018",
      latitude: 18.9942,
      longitude: 72.8195,
      imageUrl: "/images/experiences/rooftop-evening.png",
      durationMinutes: 120,
      indicativePriceInr: 1250,
      priceTier: PriceTier.PREMIUM,
      minGroupSize: 2,
      maxGroupSize: 6,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "AER-ROOF-2100",
    },
    {
      freezmeId: "FRZ-MUM-104",
      slug: "ajivasan-vinyl-jazz-listening",
      title: "Midnight Vinyl & Indie Jazz Listening Bar",
      subtitle: "Hi-fi analog turntable sets, dim amber lighting & small-batch mocktails",
      description:
        "An acoustic listening sanctuary tucked behind Juhu's palm avenues. Strictly curated vinyl sessions from Bombay's independent selectors.",
      category: ExperienceCategory.EVENTS,
      subcategory: "Live Music & Jazz",
      moodTags: ["date-night", "relax-unwind"],
      vibeKeywords: ["music", "jazz", "vinyl", "indie", "juhu", "chill", "night"],
      neighborhood: "Juhu",
      address: "Juhu Tara Rd, Near Maneckji Cooper, Juhu, Mumbai 400049",
      latitude: 19.0988,
      longitude: 72.8266,
      imageUrl: "/images/experiences/jazz-supper.png",
      durationMinutes: 110,
      indicativePriceInr: 850,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 6,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "VINYL-JUHU-20",
    },
    {
      freezmeId: "FRZ-MUM-105",
      slug: "lower-parel-karting-grand-prix",
      title: "Electric Rooftop Go-Karting Grand Prix",
      subtitle: "High-torque electric karts, F1 telemetry lap sheets & group podium trophies",
      description:
        "Race 12-lap timed heats under floodlights at Lower Parel's multi-level circuit. Includes helmet cam telemetry and crew leaderboard.",
      category: ExperienceCategory.ACTIVITIES,
      subcategory: "Go-Karting & Racing",
      moodTags: ["adventure", "fun-with-friends"],
      vibeKeywords: ["karting", "racing", "exciting", "bored", "friends", "adrenaline", "birthday"],
      neighborhood: "Lower Parel",
      address: "Sky Deck, Kamala Mills Compound, Lower Parel, Mumbai 400013",
      latitude: 18.9994,
      longitude: 72.8267,
      imageUrl: "/images/experiences/karting-arena.png",
      durationMinutes: 60,
      indicativePriceInr: 890,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 12,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "KART-MILLS-04",
    },
    {
      freezmeId: "FRZ-MUM-106",
      slug: "mystery-rooms-bandra-heist",
      title: "The Colaba Mint Escape Room Challenge",
      subtitle: "60-minute tactile puzzle heist for 2 to 8 players with live game master",
      description:
        "Decode mechanical safes, ultraviolet ciphers, and hidden passages in Mumbai's highest-rated live-action escape chamber.",
      category: ExperienceCategory.ACTIVITIES,
      subcategory: "Escape Room",
      moodTags: ["fun-with-friends", "adventure"],
      vibeKeywords: ["escape", "puzzle", "friends", "birthday", "family", "indoor", "group"],
      neighborhood: "Colaba",
      address: "Apollo Bunder, Arthur Bunder Rd, Colaba, Mumbai 400005",
      latitude: 18.9165,
      longitude: 72.8286,
      imageUrl: "/images/experiences/karting-arena.png",
      durationMinutes: 75,
      indicativePriceInr: 750,
      priceTier: PriceTier.BUDGET,
      minGroupSize: 2,
      maxGroupSize: 8,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: false,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "ESC-COLABA-09",
    },
    {
      freezmeId: "FRZ-MUM-107",
      slug: "maison-inox-directors-cut",
      title: "Jio World Maison IMAX & Recliner Lounge",
      subtitle: "Dolby Atmos + chef-curated truffle popcorn & full-recline leather pods",
      description:
        "Compare showtimes, convenience fees, and exact seat rows across authorised ticketing suppliers without leaving Freezme.",
      category: ExperienceCategory.MOVIES,
      subcategory: "Luxury Cinema",
      moodTags: ["date-night", "relax-unwind", "fun-with-friends"],
      vibeKeywords: ["movie", "cinema", "imax", "film", "family", "bkc", "bandra"],
      neighborhood: "Bandra West",
      address: "Jio World Plaza, Bandra Kurla Complex / Bandra East Link, Mumbai 400051",
      latitude: 19.0652,
      longitude: 72.8618,
      imageUrl: "/images/experiences/cinema-lounge.png",
      durationMinutes: 165,
      indicativePriceInr: 680,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 10,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "MAISON-IMAX-730",
    },
    {
      freezmeId: "FRZ-MUM-108",
      slug: "mandwa-sunrise-sea-kayak",
      title: "Arabian Sea Sunrise Kayaking & Coastal Chai",
      subtitle: "Guided beginner-friendly double kayaks off Chowpatty & Mandwa cove",
      description:
        "Paddle past Mumbai's historic coastline at golden hour with certified water safety instructors, dry bags, and hot Irani chai on shore.",
      category: ExperienceCategory.ACTIVITIES,
      subcategory: "Water Adventure",
      moodTags: ["adventure", "relax-unwind"],
      vibeKeywords: ["kayak", "sea", "sunrise", "adventure", "outdoor", "family", "morning"],
      neighborhood: "Colaba",
      address: "Radio Club Jetty, Apollo Bunder, Colaba, Mumbai 400001",
      latitude: 18.9182,
      longitude: 72.8331,
      imageUrl: "/images/experiences/kayak-alibaug.png",
      durationMinutes: 120,
      indicativePriceInr: 950,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 10,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "KAYAK-MUM-0630",
    },
    {
      freezmeId: "FRZ-MUM-109",
      slug: "kala-ghoda-pottery-and-wine",
      title: "Kala Ghoda Wheel Pottery & Artisanal Tapas",
      subtitle: "Hands-on terracotta wheel workshop inside a 1920s Fort gallery",
      description:
        "Shape two glazed stoneware bowls guided by studio ceramicists while enjoying small-batch sangria and wood-fired flatbreads.",
      category: ExperienceCategory.ACTIVITIES,
      subcategory: "Craft & Culinary",
      moodTags: ["date-night", "relax-unwind"],
      vibeKeywords: ["pottery", "art", "creative", "kala ghoda", "family", "parents", "children"],
      neighborhood: "Kala Ghoda",
      address: "14 Rope Walk Lane, Kala Ghoda, Fort, Mumbai 400001",
      latitude: 18.9277,
      longitude: 72.8321,
      imageUrl: "/images/experiences/art-cafe.png",
      durationMinutes: 110,
      indicativePriceInr: 1100,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 8,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: false,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "KG-POTTERY-16",
    },
    {
      freezmeId: "FRZ-MUM-110",
      slug: "juhu-botanical-sound-spa",
      title: "Sea-Breeze Ayurvedic Spa & Sound Bath",
      subtitle: "60-minute deep-tissue botanical therapy + Tibetan singing bowl recovery",
      description:
        "Unplug from Mumbai traffic in an aroma-lit teak sanctuary overlooking Juhu palms. Includes herbal infusion ritual.",
      category: ExperienceCategory.STAYS,
      subcategory: "Wellness & Spa",
      moodTags: ["relax-unwind", "date-night"],
      vibeKeywords: ["spa", "relax", "massage", "unwind", "wellness", "juhu", "parents"],
      neighborhood: "Juhu",
      address: "12 Juhu Tara Rd, Santacruz West, Mumbai 400049",
      latitude: 19.1045,
      longitude: 72.8258,
      imageUrl: "/images/experiences/spa-unwind.png",
      durationMinutes: 90,
      indicativePriceInr: 1650,
      priceTier: PriceTier.PREMIUM,
      minGroupSize: 1,
      maxGroupSize: 4,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "JUHU-SPA-44",
    },
    {
      freezmeId: "FRZ-MUM-111",
      slug: "bandra-rooftop-padel-social",
      title: "Floodlit Padel & Cold-Brew Social Court",
      subtitle: "90-minute glass-walled court session with rackets, balls & electrolytes",
      description:
        "Mumbai's fastest-growing crew sport. Book a private 4-player padel court under lights with post-match kombucha bar.",
      category: ExperienceCategory.SPORTS,
      subcategory: "Padel & Racquet",
      moodTags: ["fun-with-friends", "adventure"],
      vibeKeywords: ["padel", "sports", "friends", "bandra", "evening", "fitness", "game"],
      neighborhood: "Bandra West",
      address: "Off Carter Road, Bandra West, Mumbai 400050",
      latitude: 19.0631,
      longitude: 72.8224,
      imageUrl: "/images/experiences/karting-arena.png",
      durationMinutes: 90,
      indicativePriceInr: 650,
      priceTier: PriceTier.BUDGET,
      minGroupSize: 2,
      maxGroupSize: 6,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: false,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "PADEL-CARTER-02",
    },
    {
      freezmeId: "FRZ-MUM-112",
      slug: "powai-lakeside-craft-bowling",
      title: "Neon Bowling Lanes & Wood-Fired Pizza",
      subtitle: "2 tournament games + artisanal sourdough pizzas for groups up to 10",
      description:
        "Built for spontaneous crew hangouts and birthday nights in Powai with private lane seating and arcade tokens.",
      category: ExperienceCategory.SPORTS,
      subcategory: "Bowling & Arcade",
      moodTags: ["fun-with-friends", "adventure"],
      vibeKeywords: ["bowling", "friends", "birthday", "family", "children", "powai", "arcade"],
      neighborhood: "Powai",
      address: "Galleria Arcade, Hiranandani Gardens, Powai, Mumbai 400076",
      latitude: 19.1197,
      longitude: 72.9079,
      imageUrl: "/images/experiences/comedy-club.png",
      durationMinutes: 100,
      indicativePriceInr: 720,
      priceTier: PriceTier.BUDGET,
      minGroupSize: 2,
      maxGroupSize: 10,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: false,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "BOWL-POWAI-11",
    },
    {
      freezmeId: "FRZ-MUM-113",
      slug: "mahabaleshwar-mist-villa-escape",
      title: "Boutique Courtyard Stay & Sunset Picnic",
      subtitle: "Architectural heritage villa suite in Colaba or Alibaug ferry-connect stay",
      description:
        "Weekend micro-escape with breakfast on a private veranda, curated neighborhood walk, and late Sunday checkout.",
      category: ExperienceCategory.STAYS,
      subcategory: "Weekend Getaway",
      moodTags: ["relax-unwind", "date-night"],
      vibeKeywords: ["stay", "weekend", "getaway", "boutique", "hotel", "family", "colaba"],
      neighborhood: "Colaba",
      address: "Mandlik Rd, Colaba Causeway, Mumbai 400001",
      latitude: 18.9209,
      longitude: 72.8315,
      imageUrl: "/images/experiences/spa-unwind.png",
      durationMinutes: 1440,
      indicativePriceInr: 2900,
      priceTier: PriceTier.PREMIUM,
      minGroupSize: 1,
      maxGroupSize: 4,
      bookingMethod: BookingMethod.PARTNER_REDIRECT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: false,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "STAY-COLABA-22",
    },
    {
      freezmeId: "FRZ-MUM-114",
      slug: "andheri-indie-concert-warehouse",
      title: "Warehouse Live: Indie Synth & Electronic Night",
      subtitle: "3 live acts, spatial light rig & street-food courtyard in Andheri",
      description:
        "Mumbai's premier Saturday warehouse gig featuring live visual projection and courtyard pop-up kitchens.",
      category: ExperienceCategory.EVENTS,
      subcategory: "Live Concert",
      moodTags: ["fun-with-friends", "adventure"],
      vibeKeywords: ["concert", "music", "live", "andheri", "friends", "saturday", "party"],
      neighborhood: "Andheri West",
      address: "Fun Republic Lane, Veera Desai Industrial Estate, Andheri West, Mumbai 400053",
      latitude: 19.1369,
      longitude: 72.8339,
      imageUrl: "/images/experiences/jazz-supper.png",
      durationMinutes: 180,
      indicativePriceInr: 999,
      priceTier: PriceTier.MID,
      minGroupSize: 1,
      maxGroupSize: 10,
      bookingMethod: BookingMethod.UNIFIED_CHECKOUT,
      cancellationPolicy: "All sales are final.",
      refundableUntilHours: 0,
      rating: 0,
      reviewCount: 0,
      isFeatured: true,
      primaryPartnerId: directPartner.id,
      externalSupplierRef: "WH-CONCERT-SAT",
    },
  ];

  const createdExperiences: Record<string, { id: string; freezmeId: string; title: string }> = {};
  for (const seed of catalogSeeds) {
    const exp = await prisma.experienceCatalog.create({
      data: {
        ...seed,
        // Real venues get their checked wording; see prisma/real-venues.ts
        ...(REAL_VENUE_CONTENT[seed.freezmeId] ?? {}),
        city: "Mumbai",
        galleryUrls: [seed.imageUrl],
      },
    });
    createdExperiences[seed.freezmeId] = exp;
  }

  // 5. Experience Graph Edges (The long-term Experience Graph moat)
  await prisma.experienceGraphEdge.createMany({
    data: [
      {
        fromExperienceId: createdExperiences["FRZ-MUM-101"].id,
        toExperienceId: createdExperiences["FRZ-MUM-102"].id,
        relationType: GraphRelationType.PAIRS_BEFORE,
        weight: 0.96,
        reason: REAL_EDGE_REASONS["FRZ-MUM-101>FRZ-MUM-102"],
      },
      {
        fromExperienceId: createdExperiences["FRZ-MUM-102"].id,
        toExperienceId: createdExperiences["FRZ-MUM-103"].id,
        relationType: GraphRelationType.PAIRS_AFTER,
        weight: 0.94,
        reason: REAL_EDGE_REASONS["FRZ-MUM-102>FRZ-MUM-103"],
      },
      {
        fromExperienceId: createdExperiences["FRZ-MUM-105"].id,
        toExperienceId: createdExperiences["FRZ-MUM-114"].id,
        relationType: GraphRelationType.PAIRS_AFTER,
        weight: 0.9,
        reason: "High-energy karting transitions straight into Saturday live concert",
      },
      {
        fromExperienceId: createdExperiences["FRZ-MUM-108"].id,
        toExperienceId: createdExperiences["FRZ-MUM-109"].id,
        relationType: GraphRelationType.SAME_NEIGHBORHOOD,
        weight: 0.89,
        reason: "Both clustered in Colaba / Kala Ghoda heritage quarter",
      },
      {
        fromExperienceId: createdExperiences["FRZ-MUM-110"].id,
        toExperienceId: createdExperiences["FRZ-MUM-104"].id,
        relationType: GraphRelationType.PAIRS_AFTER,
        weight: 0.91,
        reason: "Juhu spa recovery pairs effortlessly with vinyl listening lounge",
      },
    ],
  });

  // 6. Tier 2: Direct-merchant inventory fixtures (local dev / e2e only; production uses partner-entered inventory)
  const inTwoHours = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const inFourHours = new Date(Date.now() + 4 * 60 * 60 * 1000);
  const tomorrowEvening = new Date(Date.now() + 26 * 60 * 60 * 1000);
  const validUntil = new Date(Date.now() + 72 * 60 * 60 * 1000);

  await prisma.liveInventorySlot.createMany({
    data: [
      // FRZ-MUM-101 Subko Coffee (Direct Merchant)
      {
        experienceId: createdExperiences["FRZ-MUM-101"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Subko Direct",
        supplierProductRef: "SUBKO-5PM",
        slotLabel: "Sat • 5:00 PM Courtyard Flight",
        startsAt: inTwoHours,
        endsAt: new Date(inTwoHours.getTime() + 75 * 60 * 1000),
        basePriceInr: 350,
        convenienceFeeInr: 0,
        offerLabel: "Zero Convenience Fee",
        discountInr: 0,
        finalPriceInr: 350,
        availableUnits: 10,
        seatSummary: "Courtyard Veranda • Table for 2–4",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-102 Habitat Comedy — COMPARE 3 SUPPLIERS!
      {
        experienceId: createdExperiences["FRZ-MUM-102"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Habitat Box Office Direct",
        supplierProductRef: "HAB-DIR-1900",
        slotLabel: "Sat • 7:00 PM Prime Showcase",
        startsAt: inFourHours,
        endsAt: new Date(inFourHours.getTime() + 90 * 60 * 1000),
        basePriceInr: 599,
        convenienceFeeInr: 0,
        offerLabel: "Direct Merchant • No Fee",
        discountInr: 0,
        finalPriceInr: 599,
        availableUnits: 14,
        seatSummary: "Center Rows C–E (Unassigned best-available)",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-103 Rooftop Supper (District + Direct)
      {
        experienceId: createdExperiences["FRZ-MUM-103"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Venue Concierge Direct",
        supplierProductRef: "AER-DIR-2100",
        slotLabel: "Sat • 9:00 PM Candlelight Lounge",
        startsAt: tomorrowEvening,
        endsAt: new Date(tomorrowEvening.getTime() + 120 * 60 * 1000),
        basePriceInr: 1250,
        convenienceFeeInr: 0,
        offerLabel: "Complimentary Welcome Sparkling",
        discountInr: 0,
        finalPriceInr: 1250,
        availableUnits: 6,
        seatSummary: "Candlelit Cabana Alcove",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-107 Luxury Cinema — COMPARE 3 SUPPLIERS!
      // FRZ-MUM-104 Vinyl Jazz
      {
        experienceId: createdExperiences["FRZ-MUM-104"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Vinyl Bar Direct",
        supplierProductRef: "VINYL-2030",
        slotLabel: "Sat • 8:30 PM Analog Session",
        startsAt: tomorrowEvening,
        endsAt: new Date(tomorrowEvening.getTime() + 110 * 60 * 1000),
        basePriceInr: 850,
        convenienceFeeInr: 0,
        offerLabel: "Includes 1 Artisanal Mocktail",
        discountInr: 0,
        finalPriceInr: 850,
        availableUnits: 12,
        seatSummary: "Acoustic Sweet-Spot Lounge",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-105 Karting
      {
        experienceId: createdExperiences["FRZ-MUM-105"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Sky Circuit Direct",
        supplierProductRef: "KART-1800",
        slotLabel: "Sat • 6:00 PM Sunset Heat",
        startsAt: inFourHours,
        endsAt: new Date(inFourHours.getTime() + 60 * 60 * 1000),
        basePriceInr: 890,
        convenienceFeeInr: 0,
        offerLabel: "Free Helmet Telemetry Video",
        discountInr: 0,
        finalPriceInr: 890,
        availableUnits: 16,
        seatSummary: "12 Laps • Up to 10 Karts on Grid",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-106 Escape Room
      {
        experienceId: createdExperiences["FRZ-MUM-106"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Colaba Mint Escape Direct",
        supplierProductRef: "ESC-1730",
        slotLabel: "Sat • 5:30 PM Private Chamber",
        startsAt: inTwoHours,
        endsAt: new Date(inTwoHours.getTime() + 75 * 60 * 1000),
        basePriceInr: 750,
        convenienceFeeInr: 0,
        offerLabel: "Private Group Lock",
        discountInr: 0,
        finalPriceInr: 750,
        availableUnits: 8,
        seatSummary: "Exclusive Chamber Booking",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-108 Sea Kayak
      {
        experienceId: createdExperiences["FRZ-MUM-108"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Bombay Paddle Collective",
        supplierProductRef: "KAYAK-SUNRISE",
        slotLabel: "Sun • 6:30 AM Sunrise Tide",
        startsAt: tomorrowEvening,
        endsAt: new Date(tomorrowEvening.getTime() + 120 * 60 * 1000),
        basePriceInr: 950,
        convenienceFeeInr: 0,
        offerLabel: "Includes Safety Gear & Chai",
        discountInr: 0,
        finalPriceInr: 950,
        availableUnits: 12,
        seatSummary: "Tandem & Solo Kayaks Available",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-109 Pottery
      {
        experienceId: createdExperiences["FRZ-MUM-109"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Fort Clay Studio",
        supplierProductRef: "POTTERY-1600",
        slotLabel: "Sun • 4:00 PM Wheel & Tapas",
        startsAt: tomorrowEvening,
        endsAt: new Date(tomorrowEvening.getTime() + 110 * 60 * 1000),
        basePriceInr: 1100,
        convenienceFeeInr: 0,
        offerLabel: "Take 2 Kiln-Fired Pieces Home",
        discountInr: 0,
        finalPriceInr: 1100,
        availableUnits: 8,
        seatSummary: "8 Wheels Available",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-110 Spa
      // FRZ-MUM-111 Padel
      {
        experienceId: createdExperiences["FRZ-MUM-111"].id,
        partnerId: directPartner.id,
        supplierDisplayName: "Carter Court Direct",
        supplierProductRef: "PADEL-1900",
        slotLabel: "Sat • 7:00 PM Floodlit Court",
        startsAt: inFourHours,
        endsAt: new Date(inFourHours.getTime() + 90 * 60 * 1000),
        basePriceInr: 650,
        convenienceFeeInr: 0,
        offerLabel: "Rackets Included",
        discountInr: 0,
        finalPriceInr: 650,
        availableUnits: 8,
        seatSummary: "Glass Court #2",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: validUntil,
      },
      // FRZ-MUM-112 Bowling
      // FRZ-MUM-113 Stay
      // FRZ-MUM-114 Concert
    ],
  });

  // 7. Featured Sample Saturday Date Itinerary (₹700 + ₹1,200 + ₹2,500 = ₹4,400)
  await prisma.itinerary.create({
    data: {
      slug: "saturday-bandra-date-night-under-5000",
      title: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].title,
      prompt: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].prompt!,
      city: "Mumbai",
      mood: "date-night",
      partySize: 2,
      budgetInr: 5000,
      estimatedTotalInr: 4400,
      llmProvider: "experience-graph-curated",
      isLiveVerified: false,
      summary: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].summary,
      stops: {
        create: [
          {
            stepOrder: 1,
            timeLabel: "5:00 PM",
            roleLabel: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[1].roleLabel,
            experienceId: createdExperiences["FRZ-MUM-101"].id,
            estimatedCostInr: 700,
            rationale: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[1].rationale,
          },
          {
            stepOrder: 2,
            timeLabel: "7:00 PM",
            roleLabel: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[2].roleLabel,
            experienceId: createdExperiences["FRZ-MUM-102"].id,
            estimatedCostInr: 1200,
            rationale: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[2].rationale,
          },
          {
            stepOrder: 3,
            timeLabel: "9:00 PM",
            roleLabel: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[3].roleLabel,
            experienceId: createdExperiences["FRZ-MUM-103"].id,
            estimatedCostInr: 2500,
            rationale: REAL_ITINERARY_CONTENT["saturday-bandra-date-night-under-5000"].stops[3].rationale,
          },
        ],
      },
    },
  });

  await prisma.itinerary.create({
    data: {
      slug: "friends-karting-comedy-lower-parel-weekend",
      title: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].title,
      prompt: "Fun Saturday evening for 4 friends in Lower Parel & Bandra under ₹7,000",
      city: "Mumbai",
      mood: "fun-with-friends",
      partySize: 4,
      budgetInr: 7000,
      estimatedTotalInr: 6400,
      llmProvider: "experience-graph-curated",
      isLiveVerified: false,
      summary: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].summary,
      stops: {
        create: [
          {
            stepOrder: 1,
            timeLabel: "6:00 PM",
            roleLabel: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].stops[1].roleLabel,
            experienceId: createdExperiences["FRZ-MUM-105"].id,
            estimatedCostInr: 4000,
            rationale: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].stops[1].rationale,
          },
          {
            stepOrder: 2,
            timeLabel: "8:30 PM",
            roleLabel: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].stops[2].roleLabel,
            experienceId: createdExperiences["FRZ-MUM-102"].id,
            estimatedCostInr: 2400,
            rationale: REAL_ITINERARY_CONTENT["friends-karting-comedy-lower-parel-weekend"].stops[2].rationale,
          },
        ],
      },
    },
  });

  await prisma.itinerary.create({
    data: {
      slug: "sunday-colaba-kayak-and-pottery-plan",
      title: "Slow Sunday in South Mumbai: Sunrise Sea Kayak & Wheel Pottery",
      prompt: "Relaxing Sunday in Colaba & Kala Ghoda for 2 under ₹4,500",
      city: "Mumbai",
      mood: "relax-unwind",
      partySize: 2,
      budgetInr: 4500,
      estimatedTotalInr: 3698,
      llmProvider: "experience-graph-curated",
      isLiveVerified: false,
      summary:
        "Launch off Apollo Bunder at dawn for Arabian Sea kayaking, grab shore Irani chai, and settle into an afternoon wheel pottery + wine session in Kala Ghoda.",
      stops: {
        create: [
          {
            stepOrder: 1,
            timeLabel: "6:30 AM",
            roleLabel: "Sunrise sea kayak",
            experienceId: createdExperiences["FRZ-MUM-108"].id,
            estimatedCostInr: 1798,
            rationale: "Calm morning water session opposite Taj Palace waterfront.",
          },
          {
            stepOrder: 2,
            timeLabel: "4:00 PM",
            roleLabel: "Wheel pottery & wine",
            experienceId: createdExperiences["FRZ-MUM-109"].id,
            estimatedCostInr: 1900,
            rationale: "Tactile Fort art-district clay studio session for two.",
          },
        ],
      },
    },
  });

  console.log("Freezme database seeded successfully!");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
