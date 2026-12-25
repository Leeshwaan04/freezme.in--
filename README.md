# Freezme — Mumbai experiences you can plan with friends and book

Next.js (App Router) · Prisma · PostgreSQL · Dodo Payments · Resend. Everything a visitor sees is real: no demo accounts, no sandbox payments, no invented reviews or people.

## How it works

- **Sign in:** email code only (6 digits, 10 minutes, 5 attempts). New accounts get +500 Passport points.
- **Admin:** only emails listed in `FREEZME_ADMIN_EMAILS` get `/admin`. The stored role can neither grant nor keep it.
- **Venues (partners):** onboarded by you with `scripts/create-partner.ts` after you've verified them. They sign in at `/business` and enter their *own* listings and slots (each with a real date/time). A venue can only see and edit its own inventory.
- **What can be bought:** only slots from *verified* venues (ACTIVE direct merchant with at least one PARTNER login). Anything else is browse-only with a "tell me when it opens" lead form. See `src/lib/partners/verified.ts`.
- **Checkout:** seats are held for 10 minutes → Dodo hosted payment → confirmed by webhook **and** return page (single winner, no double rewards) → customer + venue emails. Abandoned holds free their seats on close, lazily on any availability read, and daily via cron.
- **Paid after the hold lapsed:** seats are re-locked if still free; if not, the booking is *not* confirmed and every address in `FREEZME_ADMIN_EMAILS` is emailed to resolve it by hand.
- **All sales are final.** There is no cancellation or refund flow and no refund copy anywhere.
- **Coupons:** validated on the server, once per account, with minimum spend and expiry.
- **Passport points:** escrowed when a hold is created, returned if the hold is released or expires.

## Setup

```bash
cp .env.example .env          # fill DATABASE_URL at minimum
npm install
npx prisma db push
npm run db:seed               # LOCAL DEV ONLY: wipes the database; refuses non-local URLs
npm run dev
```

Without `RESEND_API_KEY` nobody can receive a sign-in code; without the Dodo variables nobody can pay (the site says so instead of faking it).

## Onboard a venue

```bash
DATABASE_URL=<target> npx tsx scripts/create-partner.ts --venue "Venue Name" --email owner@venue.com --commission-bps 1400 --dry-run
DATABASE_URL=<target> npx tsx scripts/create-partner.ts --venue "Venue Name" --email owner@venue.com --commission-bps 1400
```

## Pre-launch checks

Each reads the environment (or `.env`), changes nothing unless told to, and never prints secret values.

```bash
npx tsx scripts/check-dodo-products.ts         # Dodo products charge exactly the price shown (--fix makes Passport Pro tax-inclusive)
npx tsx scripts/check-ai-providers.ts          # Gemini / OpenAI keys work (--generate also checks billing and quota)
npx tsx scripts/check-coupons.ts               # advertised codes FREEZME200 and MUMBAI15 exist and aren't expiring
npx tsx scripts/check-coupons.ts --extend-until 2027-12-31   # push their expiry out
```

Fill in `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_ENTITY_NAME`, `NEXT_PUBLIC_BUSINESS_ADDRESS` and the grievance officer settings before launch: `/terms`, `/privacy` and `/refund-policy` print them.

## Tests

```bash
npm test            # unit + database integration (needs the seeded local DB)
npm run test:e2e    # full browser suite on 4 device profiles (builds first: npm run build)
npm run lint && npx tsc --noEmit
```

The e2e server runs with `FREEZME_E2E_TEST_MODE=true`, a test-only switch that replaces the Dodo gateway and the email provider with deterministic stand-ins. It is hard-disabled when `VERCEL_ENV=production` and must never be set in a real environment.

## Production data cleanup (one-off)

`scripts/purge-demo-data.ts` removes what the old demo seed created (demo users, mock suppliers, seeded slots, invented open-table crews, invented review counts). It dry-runs by default, backs up affected rows to `scripts/backups/` (git-ignored) before `--apply`, and refuses if a real customer booking depends on the data.
