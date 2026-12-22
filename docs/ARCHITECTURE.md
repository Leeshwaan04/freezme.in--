# Freezme Technical Architecture Blueprint (Vision A — Experience OS)

> **Positioning:** *Your life. More experiences.* — An AI-powered lifestyle and experience discovery marketplace that owns the customer's decision, experience graph, booking orchestration, and rewards ecosystem while treating external suppliers as plug-and-play integrations.

---

## 1. Five Connected Products & System Boundaries

```
┌────────────────────────────────────────────────────────────────────────────┐
│  1. FREEZME CONSUMER (Web Next.js · iOS/Android React Native)              │
│     Intent-First Discovery · AI Concierge · Supplier Compare · Group Plans │
└─────────────────────────────────┬──────────────────────────────────────────┘
                                  │ HTTPS / JSON REST
┌─────────────────────────────────▼──────────────────────────────────────────┐
│  2. FREEZME CORE (App & Orchestration Backend)                             │
│     Unified Discovery · Unified Search · Booking State Machine · Payments  │
├─────────────────────────────────┬──────────────────────────────────────────┤
│  3. FREEZME CONNECT             │  5. FREEZME INTELLIGENCE                 │
│     MarketplacePartner Adapters │     Experience Graph · Preference Graph  │
│     (Direct · API · Affiliate)  │     LLM Concierge · Search Analytics     │
├─────────────────────────────────┴──────────────────────────────────────────┤
│  4. FREEZME BUSINESS & ADMIN                                               │
│     Merchant Inventory & Payouts · Partner Health · Commissions & Coupons  │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Canonical Three-Tier Data Architecture

Freezme separates data by **update frequency, ownership, and reliability requirements** so stale partner feeds never masquerade as confirmed live prices:

| Tier | Models (`prisma/schema.prisma`) | Ownership & Cadence | Purpose |
| :--- | :--- | :--- | :--- |
| **1. Catalog Data** | `ExperienceCatalog`, `ExperienceGraphEdge` | Freezme-owned; slow-changing | Canonical Freezme ID (`FRZ-MUM-*`), normalized descriptions, mood tags, geocoordinates (`latitude`, `longitude`), neighborhood, indicative price estimate, cancellation rules. |
| **2. Live Inventory** | `LiveInventorySlot` | Partner-sourced; short TTL (`expiresAt`, `lastSyncedAt`) | Real-time showtimes/slots, base price, convenience fee, partner offers, seat/slot availability, booking channel (`UNIFIED_API`, `DIRECT_MERCHANT`, `AFFILIATE_LINK`). |
| **3. Transaction Data** | `Booking`, `PaymentTransaction`, `RefundRecord`, `PassportLedger` | Freezme-owned; immutable audit trail | Idempotent booking records (`idempotencyKey`), 10-minute hold expiry (`holdExpiresAt`), Razorpay/Cashfree payment intent tracking, commission splits, refunds, Freezme Passport loyalty ledger. |

---

## 3. Seven Core Infrastructure Systems

### A. Unified Discovery Engine (`src/lib/search/discovery.ts`)
- Normalizes Movies, Events, Dining, Sports, Stays, and Activities into one `ExperienceCatalog` schema with a canonical `freezmeId`.
- Maintains `ExperienceGraphEdge` (`PAIRS_BEFORE`, `PAIRS_AFTER`, `SIMILAR_VIBE`, `SAME_NEIGHBORHOOD`) to assemble cohesive multi-stop plans.

### B. Unified Search Engine
- Single query endpoint `GET /api/discover` combining text matching, mood/intent tags, category filter, budget ceiling, party size, Haversine distance (`radiusKm` from Mumbai anchor coordinates), and Customer Preference Graph re-ranking.
- Backed by PostgreSQL (`pg_trgm` available for fuzzy text) and an in-memory TTL cache (`src/lib/cache.ts`, Redis-compatible interface) plus `SearchLog` capture for intent intelligence.

### C. Partner Integration Engine (`src/lib/partners/`)
All supply connects via one contract (`src/lib/partners/types.ts`):
```ts
export interface MarketplacePartner {
  readonly code: string;
  readonly name: string;
  readonly adapterType: "DIRECT_MERCHANT" | "AUTHORIZED_API" | "AFFILIATE" | "MANUAL_FEED";
  readonly capabilities: PartnerCapability[];

  searchExperiences(query: SearchQuery): Promise<ExperienceOfferSummary[]>;
  getAvailability(experienceId: string): Promise<AvailabilityResponse>;
  getPricing(experienceId: string): Promise<PricingResponse>;
  createBooking?(request: PartnerBookingRequest): Promise<PartnerBookingConfirmation>;
  getBookingStatus?(partnerBookingRef: string): Promise<PartnerBookingStatus>;
  cancelBooking?(request: PartnerCancellationRequest): Promise<PartnerCancellationResponse>;
}
```
Implemented adapters in `src/lib/partners/adapters.ts`:
1. `DirectMerchantAdapter` (Stage 1 — Full unified booking, slot decrement, instant confirmation & cancellation)
2. `BookMyShowMockAdapter` (Stage 3 pattern — Movies & live auditoriums with convenience fee & seat block modeling)
3. `DistrictMockAdapter` (Stage 3 pattern — Live concerts, comedy, dining experiences with offer comparisons)
4. `AffiliatePartnerAdapter` (Stage 2 — Discovery & pricing comparison with tracked partner handoff URL)

### D. Unified Booking Orchestration (`src/lib/bookings/orchestrator.ts`)
State machine with duplicate-booking prevention and hold expiry:
1. **`POST /api/bookings/initiate`**: Requires `idempotencyKey`. If already processed, returns the existing booking record without double-reserving inventory. Atomically decrements slot units and sets `holdExpiresAt = now + 10 min`, status `HOLD_RESERVED`.
2. **`POST /api/bookings/[id]/confirm`**: Validates hold hasn't expired (marks `EXPIRED` and releases slot if lapsed), applies Coupon + Freezme Passport points redemption, records `PaymentTransaction` (`CAPTURED`), calls `partner.createBooking(...)` if supported, computes commission (`commissionBps`) and net partner payout, issues Passport earn points (+5% value in points), transitions to `CONFIRMED`.
3. **`POST /api/bookings/[id]/cancel`**: Checks `refundableUntilHours` policy, releases inventory units, updates `RefundRecord` (`PROCESSED`), reverses or adjusts Passport ledger, transitions to `REFUNDED` or `CANCELLED`.

### E. Customer Intelligence & AI Experience Concierge (`src/lib/ai/concierge.ts`)
- Natural-language planner (`POST /api/concierge`) parses user intent (mood, budget, party size, neighborhood, time window), retrieves candidate nodes + `ExperienceGraphEdge` pairs from PostgreSQL, and orchestrates multi-stop itineraries.
- Supports **Gemini (`GEMINI_API_KEY`)** and **OpenAI (`OPENAI_API_KEY`)** structured JSON output with automatic fallback to the deterministic Experience Graph Planner when API keys are omitted locally.
- `CustomerPreferenceProfile` stores preferred moods, categories, neighborhoods, budget band, and radius, feeding personalized boosts into discovery.

### F. Payments, Commission & Freezme Passport
- Tracks gross booking amount, convenience fee, coupon discount, Passport points redeemed, platform commission (`commissionBps`), and net merchant settlement.
- Unified **Freezme Passport** ledger (`EARN`, `REDEEM`, `BONUS`) shared across Dining, Movies, Events, Sports, Stays, and Activities.

### G. Admin & Partner Dashboards
- **`/business` (Freezme Business)**: Direct merchants create/manage catalog experiences, live slots, pricing, bookings, and settlement payouts.
- **`/admin` (Freezme Admin)**: Partner adapter health/capabilities monitor, catalog vs live inventory vs transaction views, commission analytics, coupon management, and `SearchLog` demand insights.

---

## 4. API Specification Summary

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` | `POST` / `GET` | Scrypt-hashed auth + HTTP-only DB sessions + Demo persona switch |
| `/api/discover` | `GET` | Unified search with geo radius, budget, mood, category & preference boost |
| `/api/experiences/[id]` | `GET` | Canonical catalog detail + Experience Graph pairings + live offers |
| `/api/experiences/[id]/live-offers` | `GET` | Live multi-supplier comparison via `MarketplacePartner` adapters |
| `/api/concierge` | `POST` | Natural-language AI itinerary generation + persistence |
| `/api/itineraries/[id]/verify-live` | `POST` | Live availability & pricing check across all stops in an itinerary |
| `/api/plans`, `/api/plans/[slug]`, `/api/plans/[slug]/vote` | `GET` / `POST` | Shareable social group plans, budget splitting & voting |
| `/api/bookings/initiate`, `/api/bookings/[id]/confirm`, `/api/bookings/[id]/cancel` | `POST` | Idempotent unified booking orchestration, hold expiry & refunds |
| `/api/passport` | `GET` / `PUT` | Passport points balance, ledger & Customer Preference Profile |
| `/api/business/inventory` | `GET` / `POST` | Partner inventory & live slot management + payout summary |
| `/api/admin/overview` | `GET` / `POST` | Partner adapter health, commission metrics, coupons & search analytics |
| `/api/waitlist` | `POST` | 30-day validation early-access signups |

---

## 5. Three-Stage Supply & 30-Day Validation Roadmap

1. **Stage 1 (Days 1–30 — Mumbai Direct Supply):** Onboard 100 Mumbai restaurants, 20 activity providers, and 10 comedy/event collectives via **Freezme Business** (`/business`). Validate landing page, AI concierge itineraries, and group voting with 100–200 interviews and 500+ waitlist leads.
2. **Stage 2 (Months 2–4 — Official APIs & Affiliates):** Plug in Stage 2 `AffiliatePartnerAdapter` feeds alongside direct merchants to widen coverage in Pune & Bengaluru without waiting on enterprise ticketing approvals.
3. **Stage 3 (Months 4+ — Enterprise Integrations):** Upgrade major categories to `AUTHORIZED_API` adapters (`BookMyShow`, `District`, table-management & hotel channel managers) behind the unchanged `MarketplacePartner` contract.
