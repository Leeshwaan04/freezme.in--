# Architecture (current)

**Data**
- *Catalog* (`ExperienceCatalog`, `ExperienceGraphEdge`): listings and "pairs well with" links. Browse-only until a verified venue adds slots.
- *Inventory* (`LiveInventorySlot`): venue-entered slots with a real start time; seats decrement atomically when a hold is created and return on release/expiry.
- *Transactions* (`Booking`, `PaymentTransaction`, `PassportLedger`): idempotent bookings (`idempotencyKey`), `couponCode` for once-per-account coupons, escrowed Passport points.

**Booking state machine** — `HOLD_RESERVED → CONFIRMED` (payment verified with Dodo; exactly one confirm wins) · `HOLD_RESERVED → EXPIRED | CANCELLED` (seats + points returned). A verified payment arriving after `EXPIRED/CANCELLED` re-locks seats if free, otherwise alerts admins. No refund path exists by design.

**Trust boundaries**
- Admin = `FREEZME_ADMIN_EMAILS` only (`src/lib/auth.ts`).
- Bookable = verified partner only (`src/lib/partners/verified.ts`), enforced in discovery, offers, and `initiateBookingHold`.
- Customers never receive commission/payout figures (`src/lib/bookings/serialize.ts`).
- Venue APIs are scoped to the signed-in venue (`/api/business/inventory`).

**Key routes** — `/api/auth/otp/{request,verify}`, `/api/bookings/{initiate,[id]/confirm,[id]/release}`, `/api/payments/dodo/{checkout,verify}`, `/api/webhooks/dodo`, `/api/coupons/validate`, `/api/cron/release-holds`, `/api/business/{inventory,leads}`, `/api/plans/**`, `/api/passport/**`.
