# Freezme — Vision A: Experience OS

> **Your life. More experiences.** — An AI-powered lifestyle and experience discovery marketplace built with Next.js App Router, Tailwind CSS, Prisma, and PostgreSQL.

Freezme owns the customer's decision, canonical discovery database, Experience Graph, booking orchestration, payments/commissions, and unified Passport rewards — while connecting direct merchants and external supply platforms through plug-and-play `MarketplacePartner` adapters.

## Architecture & Blueprint

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) or visit `/architecture` in the running app for the full technical blueprint covering:
- **5 Connected Products:** Consumer, Core, Connect, Business, and Intelligence
- **3-Tier Data Separation (`prisma/schema.prisma`):**
  1. **Catalog Data** (`ExperienceCatalog`, `ExperienceGraphEdge`)
  2. **Live Inventory** (`LiveInventorySlot` with explicit `lastSyncedAt` & `expiresAt`)
  3. **Transaction Data** (`Booking`, `PaymentTransaction`, `RefundRecord`, `PassportLedger`)
- **Partner Integration Engine (`src/lib/partners/`):** `DirectMerchantAdapter`, `BookMyShowMockAdapter`, `DistrictMockAdapter`, and `AffiliatePartnerAdapter` implementing `MarketplacePartner`
- **Unified Booking Orchestration (`src/lib/bookings/orchestrator.ts`):** `Idempotency-Key` duplicate prevention, 10-minute slot holds, coupon & Passport points calculation, **Passport Pro (`₹299/quarter`) zero-fee & 2x points**, live **Dodo Payments** checkout + Standard Webhooks verification (`src/lib/payments/dodo.ts`), Razorpay HMAC verification (`src/lib/payments/razorpay.ts`), Sandbox fallback for local dev, and automated refund releases
- **Open Social Tables & Group Consensus (`/plans`, `/plans/[slug]`):** Shareable friend voting rooms plus solo-friendly Mumbai Open Social Tables where individuals claim seats and meet new crews
- **AI Experience Concierge (`src/lib/ai/concierge.ts`):** Live Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) structured itinerary planning with automatic deterministic Experience Graph fallback

## Local Development Setup

### 1. Prerequisites
- Node.js 20+
- PostgreSQL running locally (`psql` / `pg_isready`)

### 2. Configure Environment
```bash
cp .env.example .env
```
Update `DATABASE_URL` in `.env` for your PostgreSQL instance, and optionally provide `GEMINI_API_KEY` or `OPENAI_API_KEY` for live LLM concierge generation (without an API key, Freezme falls back to its local Experience Graph planner).

### 3. Install, Migrate & Seed Mumbai Experience Graph
```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
```

### 4. Run & Test
```bash
npm run dev      # Start Next.js dev server on http://localhost:3000
npm test         # Run Vitest backend integration tests against PostgreSQL
npm run lint     # Run ESLint
npm run build    # Production build
```

## Demo Accounts (1-Click Switcher in Auth Modal)
- **Consumer:** `aarav@freezme.in` / `freezme123`
- **Merchant Partner:** `partner@bayside.in` / `freezme123`
- **Admin:** `admin@freezme.in` / `freezme123`

**Active Coupons:** `FREEZME200` (₹200 flat off), `MUMBAI15` (15% off up to ₹500).
