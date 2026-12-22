"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Layers,
  Database,
  Cpu,
  ShieldCheck,
  Store,
  Compass,
  ArrowRight,
  GitBranch,
  Code2,
} from "lucide-react";

const CONNECTED_PRODUCTS = [
  {
    id: "consumer",
    number: "01",
    name: "Freezme Consumer",
    tagline: "Intent-First Discovery · AI Concierge · Group Plans",
    surface: "/, /plans, /bookings, /passport",
    description:
      "Owns the customer relationship from mood-driven inspiration to multi-stop itinerary synthesis, social group voting, and unified checkout.",
    keyPrimitives: ["Intent Hero", "Complete Plan Timeline", "Supplier Comparison Drawer", "Group Consensus Room"],
  },
  {
    id: "core",
    number: "02",
    name: "Freezme Core",
    tagline: "Unified Discovery · Search · Booking State Machine",
    surface: "/api/discover, /api/bookings/*",
    description:
      "Normalizes diverse categories behind canonical Freezme IDs (FRZ-MUM-*), enforces idempotent booking holds with 10-minute atomic inventory locks, and settles Razorpay/Cashfree intents.",
    keyPrimitives: ["Haversine Geo Search", "20s TTL Cache", "Idempotency Keys", "Hold Expiry & Refunds"],
  },
  {
    id: "connect",
    number: "03",
    name: "Freezme Connect",
    tagline: "MarketplacePartner Adapters (Direct · API · Affiliate)",
    surface: "/api/experiences/[id]/live-offers, /admin",
    description:
      "Treats every external supplier as a plug-and-play adapter implementing one TypeScript contract with graceful capability degradation.",
    keyPrimitives: ["DirectMerchantAdapter", "BookMyShowMockAdapter", "DistrictMockAdapter", "AffiliatePartnerAdapter"],
  },
  {
    id: "business",
    number: "04",
    name: "Freezme Business",
    tagline: "Direct Merchant Inventory & T+2 Payouts",
    surface: "/business, /api/business/inventory",
    description:
      "Onboards Mumbai venues directly with zero-convenience-fee slots, real-time unit decrementing, and transparent commission & net payout accounting.",
    keyPrimitives: ["Direct Catalog Publishing", "Live Slot Creator", "Commission Bps Ledger", "Net Settlement View"],
  },
  {
    id: "intelligence",
    number: "05",
    name: "Freezme Intelligence",
    tagline: "Experience Graph · Preference Graph · AI Concierge",
    surface: "/passport, /api/concierge",
    description:
      "Connects venues with directional ExperienceGraphEdge relationships (PAIRS_BEFORE, PAIRS_AFTER) and boosts discovery via each user's Taste Graph.",
    keyPrimitives: ["ExperienceGraphEdge", "CustomerPreferenceProfile", "Gemini / OpenAI + Local Fallback", "SearchLog Funnel"],
  },
];

const CORE_SYSTEMS = [
  {
    code: "A",
    title: "Unified Discovery Engine",
    file: "src/lib/search/discovery.ts",
    detail: "Normalizes Movies, Events, Dining, Sports, Stays & Activities into canonical FRZ-MUM-* nodes paired via ExperienceGraphEdge.",
  },
  {
    code: "B",
    title: "Unified Search Engine",
    file: "GET /api/discover",
    detail: "Single query endpoint combining full-text matching, mood tags, category, budget cap, Haversine distance, TTL cache, and SearchLog telemetry.",
  },
  {
    code: "C",
    title: "Partner Integration Engine",
    file: "src/lib/partners/registry.ts",
    detail: "Fan-out across active MarketplacePartner adapters to compare live availability, convenience fees, and instant offers side by side.",
  },
  {
    code: "D",
    title: "Unified Booking Orchestration",
    file: "src/lib/bookings/orchestrator.ts",
    detail: "Atomic slot unit decrement, idempotencyKey replay protection, 10:00 hold expiry check, payment capture, and automated refund processing.",
  },
  {
    code: "E",
    title: "AI Experience Concierge",
    file: "src/lib/ai/concierge.ts",
    detail: "Natural-language planner parsing mood, budget & party size into cohesive 2–3 stop Mumbai timelines using LLM or Experience Graph fallback.",
  },
  {
    code: "F",
    title: "Payments & Freezme Passport",
    file: "src/app/api/passport/route.ts",
    detail: "Unified cross-category loyalty ledger (EARN 5% / REDEEM up to 30% / BONUS) plus Explorer, Insider & Curator membership tiers.",
  },
  {
    code: "G",
    title: "Merchant & Admin Consoles",
    file: "/business & /admin",
    detail: "Self-serve Stage-1 merchant onboarding, adapter status toggles, coupon creation, and live validation metrics.",
  },
];

const BOOKING_STATES = [
  {
    state: "INITIATED",
    trigger: "Client sends idempotencyKey + slotId",
    guarantee: "Duplicate requests return existing booking without re-decrementing inventory.",
  },
  {
    state: "HOLD_RESERVED",
    trigger: "POST /api/bookings/initiate",
    guarantee: "PostgreSQL transaction atomically decrements LiveInventorySlot and sets 10-minute TTL.",
  },
  {
    state: "CONFIRMED",
    trigger: "POST /api/bookings/[id]/confirm",
    guarantee: "Captures Razorpay/Cashfree sandbox intent, calls adapter.createBooking, credits +5% Passport pts.",
  },
  {
    state: "EXPIRED",
    trigger: "holdExpiresAt < now during confirm",
    guarantee: "Automatically transitions hold to EXPIRED and increments availableUnits back onto slot.",
  },
  {
    state: "REFUNDED",
    trigger: "POST /api/bookings/[id]/cancel",
    guarantee: "Notifies partner adapter, restores slot units, creates PROCESSED RefundRecord, restores points.",
  },
];

const INFRA_BUDGET = [
  {
    item: "Core Engineering & Experience OS Build",
    range: "₹9.0L – ₹14.0L",
    notes: "Next.js web, React Native shell, PostgreSQL/Prisma schema, Connect adapters & Booking Orchestrator.",
  },
  {
    item: "Mumbai Supply Ops & Stage-1 Merchant Onboarding",
    range: "₹3.5L – ₹5.5L",
    notes: "Onboard 100 restaurants, 20 activity venues & 10 comedy/event collectives across Bandra, Parel & Colaba.",
  },
  {
    item: "Cloud Infrastructure, Postgres, Redis & Observability",
    range: "₹2.0L – ₹3.5L",
    notes: "Managed PostgreSQL (pg_trgm), low-latency Redis cache for Tier-2 live slot TTLs, Sentry & APM.",
  },
  {
    item: "AI LLM Concierge, Maps & Geocoding APIs",
    range: "₹1.5L – ₹2.5L",
    notes: "Gemini 2.5 Flash / OpenAI structured planning tokens, neighborhood Haversine clustering & distance matrices.",
  },
  {
    item: "Payment Gateway KYB, Compliance & Seed Rewards Pool",
    range: "₹1.5L – ₹2.0L",
    notes: "Razorpay/Cashfree Marketplace split settlements (T+2), GST invoicing & Founder Cohort Passport bonus pool.",
  },
];

export default function ArchitectureBlueprintPage() {
  const [activeProductId, setActiveProductId] = useState("consumer");
  const [activeBookingIdx, setActiveBookingIdx] = useState(1);

  const activeProduct =
    CONNECTED_PRODUCTS.find((p) => p.id === activeProductId) ?? CONNECTED_PRODUCTS[0];
  const activeBookingState = BOOKING_STATES[activeBookingIdx] ?? BOOKING_STATES[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-12">
      {/* Header */}
      <header className="border-b border-[#E5DDD0] pb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-data border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Vision A Engineering Blueprint
          </span>
          <span className="font-mono-data border border-[#236B4E]/30 bg-[#E6F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#236B4E]">
            Production-Wired on Next.js 16 + PostgreSQL + Prisma
          </span>
        </div>
        <h1 className="font-serif-display text-4xl sm:text-6xl text-[#141312]">
          Freezme Experience OS Architecture
        </h1>
        <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#5A544C]">
          How Freezme owns customer intent, the Experience Graph, booking orchestration, and
          cross-category Passport rewards while treating external ticketing and hospitality APIs as
          modular, swappable adapters.
        </p>
      </header>

      {/* 1. 5 Connected Products */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-3xl text-[#141312]">
            1. Five Connected Products &amp; System Boundaries
          </h2>
          <Compass className="h-5 w-5 text-[#D94E28]" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2">
            {CONNECTED_PRODUCTS.map((prod) => {
              const selected = prod.id === activeProduct.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setActiveProductId(prod.id)}
                  className={`flex w-full items-center justify-between border p-4 text-left transition ${
                    selected
                      ? "border-[#141312] bg-[#1A2130] text-[#FAF7F2]"
                      : "border-[#E5DDD0] bg-white text-[#141312] hover:border-[#D94E28]"
                  }`}
                >
                  <div>
                    <span
                      className={`font-mono-data text-[10px] uppercase tracking-wider ${
                        selected ? "text-[#C98A2C]" : "text-[#D94E28]"
                      }`}
                    >
                      Product {prod.number}
                    </span>
                    <p className="font-serif-display text-xl">{prod.name}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 border border-[#E5DDD0] bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <span className="font-mono-data inline-block bg-[#FAF7F2] border border-[#E5DDD0] px-2.5 py-1 text-xs text-[#D94E28]">
                Surface: {activeProduct.surface}
              </span>
              <h3 className="font-serif-display text-3xl sm:text-4xl text-[#141312]">
                {activeProduct.name}
              </h3>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5A544C]">
                {activeProduct.tagline}
              </p>
              <p className="text-sm leading-relaxed text-[#5A544C] pt-1">
                {activeProduct.description}
              </p>
            </div>

            <div className="border-t border-[#E5DDD0] pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#141312] mb-2">
                Core Primitives
              </p>
              <div className="flex flex-wrap gap-2">
                {activeProduct.keyPrimitives.map((prim) => (
                  <span
                    key={prim}
                    className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1 text-xs text-[#141312]"
                  >
                    {prim}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Canonical 3-Tier Data Separation */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-3xl text-[#141312]">
            2. Canonical Three-Tier Data Architecture
          </h2>
          <Database className="h-5 w-5 text-[#236B4E]" />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="border border-[#E5DDD0] bg-white p-6 space-y-3">
            <span className="font-mono-data bg-[#FAF7F2] border border-[#E5DDD0] px-2.5 py-1 text-[11px] font-bold text-[#141312]">
              TIER 1 · SLOW-CHANGING
            </span>
            <h3 className="font-serif-display text-2xl text-[#141312]">Catalog Data</h3>
            <p className="font-mono-data text-xs text-[#D94E28]">
              ExperienceCatalog · ExperienceGraphEdge
            </p>
            <p className="text-xs leading-relaxed text-[#5A544C]">
              Freezme-owned canonical <span className="font-mono-data">FRZ-MUM-*</span> IDs, mood
              tags, Haversine coordinates, indicative pricing estimates, and graph pairings. Never
              overwritten by transient API glitches.
            </p>
          </div>

          <div className="border border-[#236B4E]/40 bg-[#E6F4EE]/45 p-6 space-y-3">
            <span className="font-mono-data bg-[#E6F4EE] border border-[#236B4E]/30 px-2.5 py-1 text-[11px] font-bold text-[#236B4E]">
              TIER 2 · SHORT TTL
            </span>
            <h3 className="font-serif-display text-2xl text-[#141312]">Live Inventory</h3>
            <p className="font-mono-data text-xs text-[#236B4E]">LiveInventorySlot</p>
            <p className="text-xs leading-relaxed text-[#5A544C]">
              Partner-sourced real-time slots, base prices, convenience fees, instant discounts,
              remaining unit counts, and channel flags (<span className="font-mono-data">UNIFIED_API</span> /{" "}
              <span className="font-mono-data">DIRECT_MERCHANT</span> /{" "}
              <span className="font-mono-data">AFFILIATE_LINK</span>).
            </p>
          </div>

          <div className="border border-[#C98A2C]/50 bg-[#F3ECE1]/60 p-6 space-y-3">
            <span className="font-mono-data bg-white border border-[#C98A2C]/40 px-2.5 py-1 text-[11px] font-bold text-[#916014]">
              TIER 3 · IMMUTABLE AUDIT
            </span>
            <h3 className="font-serif-display text-2xl text-[#141312]">Transaction Data</h3>
            <p className="font-mono-data text-xs text-[#916014]">
              Booking · PaymentTransaction · RefundRecord · PassportLedger
            </p>
            <p className="text-xs leading-relaxed text-[#5A544C]">
              Freezme-owned idempotent booking records, 10-minute hold timers, Razorpay/Cashfree
              capture logs, commission splits, and cross-category Passport points.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Seven Core Systems */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-3xl text-[#141312]">
            3. Seven Core Infrastructure Systems
          </h2>
          <Cpu className="h-5 w-5 text-[#D94E28]" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CORE_SYSTEMS.map((sys) => (
            <div key={sys.code} className="border border-[#E5DDD0] bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-data bg-[#141312] px-2 py-0.5 text-[11px] font-bold text-white">
                  SYS {sys.code}
                </span>
                <span className="font-mono-data text-[10px] text-[#D94E28] truncate max-w-[170px]">
                  {sys.file}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#141312]">{sys.title}</h3>
              <p className="text-xs leading-relaxed text-[#5A544C]">{sys.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. MarketplacePartner Interface + Booking State Machine */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 dusk-concierge-bg border border-[#1A2130] p-6 text-[#FAF7F2] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-2xl text-white">
              4. MarketplacePartner Contract
            </h2>
            <Code2 className="h-4 w-4 text-[#C98A2C]" />
          </div>
          <pre className="overflow-x-auto border border-white/15 bg-black/30 p-4 font-mono-data text-[11px] leading-relaxed text-[#FAF7F2]">
{`export interface MarketplacePartner {
  readonly code: string;
  readonly name: string;
  readonly adapterType:
    "DIRECT_MERCHANT" | "AUTHORIZED_API" | "AFFILIATE";
  readonly capabilities: PartnerCapability[];

  searchExperiences(q: SearchQuery): Promise<OfferSummary[]>;
  getAvailability(expId: string): Promise<AvailabilityRes>;
  getPricing(expId: string): Promise<PricingRes>;
  createBooking?(req: BookingReq): Promise<Confirmation>;
  cancelBooking?(req: CancelReq): Promise<CancelRes>;
}`}
          </pre>
          <p className="text-xs text-[#FAF7F2]/75">
            Active adapters: <span className="font-mono-data">direct-merchant</span>,{" "}
            <span className="font-mono-data">bms-mock</span>,{" "}
            <span className="font-mono-data">district-mock</span>,{" "}
            <span className="font-mono-data">affiliate-feed</span>. Manage live status on{" "}
            <Link href="/admin" className="text-[#C98A2C] underline">
              /admin
            </Link>
            .
          </p>
        </div>

        <div className="lg:col-span-6 border border-[#E5DDD0] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-2xl text-[#141312]">
              5. Booking Orchestration State Machine
            </h2>
            <GitBranch className="h-4 w-4 text-[#D94E28]" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BOOKING_STATES.map((st, idx) => (
              <button
                key={st.state}
                type="button"
                onClick={() => setActiveBookingIdx(idx)}
                className={`font-mono-data border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  activeBookingIdx === idx
                    ? "border-[#D94E28] bg-[#D94E28] text-white"
                    : "border-[#E5DDD0] bg-[#FAF7F2] text-[#141312]"
                }`}
              >
                {st.state}
              </button>
            ))}
          </div>

          <div className="border border-[#E5DDD0] bg-[#FAF7F2] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-data text-sm font-bold text-[#141312]">
                {activeBookingState.state}
              </span>
              <span className="font-mono-data text-[11px] text-[#D94E28]">
                {activeBookingState.trigger}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#5A544C]">
              {activeBookingState.guarantee}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            <Link
              href="/bookings"
              className="inline-flex items-center gap-1 border border-[#141312] px-3 py-1.5 font-semibold text-[#141312] hover:bg-[#141312] hover:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#236B4E]" />
              Inspect Live Ledger on /bookings
            </Link>
            <Link
              href="/business"
              className="inline-flex items-center gap-1 border border-[#E5DDD0] px-3 py-1.5 font-semibold text-[#5A544C] hover:border-[#141312]"
            >
              <Store className="h-3.5 w-3.5 text-[#D94E28]" />
              Merchant Portal
            </Link>
          </div>
        </div>
      </section>

      {/* 5. 3-Stage Supply Rollout & ₹17.5–27.5L Infra Allocation */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 border border-[#E5DDD0] bg-[#F3ECE1]/65 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-2xl text-[#141312]">
              6. Three-Stage Supply Rollout
            </h2>
            <Layers className="h-4 w-4 text-[#D94E28]" />
          </div>

          <div className="space-y-3">
            {[
              {
                stage: "Stage 1 · Days 1–30",
                title: "Mumbai Direct Supply",
                detail:
                  "Onboard 100 restaurants, 20 activity providers & 10 comedy/event collectives directly via Freezme Business (/business).",
              },
              {
                stage: "Stage 2 · Months 2–4",
                title: "Official Feeds & Affiliates",
                detail:
                  "Plug in AffiliatePartnerAdapter feeds alongside direct merchants to scale Pune & Bengaluru coverage without enterprise delays.",
              },
              {
                stage: "Stage 3 · Months 4+",
                title: "Enterprise Authorized APIs",
                detail:
                  "Upgrade cinema, live arena & hospitality categories to BookMyShow / District / PMS APIs behind the unchanged MarketplacePartner interface.",
              },
            ].map((s) => (
              <div key={s.stage} className="border border-[#E5DDD0] bg-white p-3.5 space-y-1">
                <span className="font-mono-data text-[10px] font-bold uppercase text-[#D94E28]">
                  {s.stage}
                </span>
                <h3 className="text-sm font-bold text-[#141312]">{s.title}</h3>
                <p className="text-xs text-[#5A544C]">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 border border-[#E5DDD0] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E5DDD0] pb-3">
            <h2 className="font-serif-display text-2xl text-[#141312]">
              7. Infra &amp; Launch Capital Allocation
            </h2>
            <span className="font-mono-data text-sm font-bold text-[#236B4E]">
              Total Envelope: ₹17.5L – ₹27.5L
            </span>
          </div>

          <div className="divide-y divide-[#E5DDD0]">
            {INFRA_BUDGET.map((row) => (
              <div key={row.item} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5 max-w-md">
                  <p className="text-xs font-bold text-[#141312]">{row.item}</p>
                  <p className="text-[11px] text-[#5A544C]">{row.notes}</p>
                </div>
                <span className="font-mono-data shrink-0 bg-[#FAF7F2] border border-[#E5DDD0] px-2.5 py-1 text-xs font-semibold text-[#141312]">
                  {row.range}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
