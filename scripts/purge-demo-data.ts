/**
 * One-off production cleanup: removes everything the old demo seed fabricated.
 *
 *   DATABASE_URL=<target> npx tsx scripts/purge-demo-data.ts            -> DRY RUN (prints what would change, writes nothing)
 *   DATABASE_URL=<target> npx tsx scripts/purge-demo-data.ts --apply    -> backs up affected rows to JSON, then applies in one transaction
 *
 * It refuses to --apply if any *real* (non-demo) customer has a booking tied to the data being removed.
 * Slots that onboarded venues entered themselves are kept, so a venue can be set up before or after this runs.
 */
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

const DEMO_USER_EMAILS = ["aarav@freezme.in", "partner@bayside.in", "admin@freezme.in"];
const MOCK_PARTNER_CODES = ["district-mock", "bms-mock", "affiliate-feed"];
// Slots under these partners came from the demo seed. Real venues get their own partner
// (code "venue-…", see scripts/create-partner.ts), and their slots are never touched.
const SEED_SLOT_PARTNER_CODES = [...MOCK_PARTNER_CODES, "direct-merchant"];
// Slugs created by the old demo seed (two had no owner, so ownership alone cannot identify them)
const SEEDED_PLAN_SLUGS = ["bandra-saturday-crew", "solo-coffee-bandra", "solo-karting-parel", "solo-kayak-colaba"];
const SEEDED_LEAD_EMAILS = ["mira.shah@example.com"];
const SEEDED_SEARCH_TEXTS = [
  "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000",
  "Find something exciting in Mumbai under ₹2,000 this Saturday",
  "Comedy show near Bandra West",
];

function host(url: string) {
  const m = url.match(/@([^/:?]+)/);
  return m ? m[1] : "unknown";
}

async function main() {
  const dbHost = host(process.env.DATABASE_URL ?? "");
  console.log(`\nTarget database host: ${dbHost}`);
  console.log(APPLY ? "MODE: APPLY (will modify data)\n" : "MODE: DRY RUN (no changes)\n");

  const demoUsers = await prisma.user.findMany({ where: { email: { in: DEMO_USER_EMAILS } } });
  const demoUserIds = demoUsers.map((u) => u.id);
  const mockPartners = await prisma.partnerIntegration.findMany({ where: { code: { in: MOCK_PARTNER_CODES } } });
  const mockPartnerIds = mockPartners.map((p) => p.id);

  // Bookings on mock suppliers or by demo users (all fabricated) vs. anything a real customer made
  // Explicit columns, so the dry run also works on a database that is one schema version behind
  const allBookings = await prisma.booking.findMany({
    select: {
      id: true,
      freezmeBookingCode: true,
      status: true,
      userId: true,
      partnerId: true,
      slotId: true,
      user: { select: { email: true } },
      partner: { select: { code: true } },
    },
  });
  const fabricatedBookings = allBookings.filter(
    (b) => demoUserIds.includes(b.userId) || mockPartnerIds.includes(b.partnerId)
  );
  const realBookingsOnAllSlots = allBookings.filter((b) => !demoUserIds.includes(b.userId));

  // Seed-fabricated inventory only; slots a real venue entered through /business stay
  const slots = await prisma.liveInventorySlot.findMany({
    where: { partner: { code: { in: SEED_SLOT_PARTNER_CODES } } },
    select: { id: true, supplierDisplayName: true, slotLabel: true, partnerId: true },
  });
  const venueSlots = await prisma.liveInventorySlot.findMany({
    where: { partner: { code: { notIn: SEED_SLOT_PARTNER_CODES } } },
    select: { supplierDisplayName: true, slotLabel: true, partner: { select: { code: true } } },
  });
  const slotIds = slots.map((s) => s.id);
  const bookingsOnSlots = allBookings.filter((b) => b.slotId && slotIds.includes(b.slotId));
  const realBookingsOnSlots = bookingsOnSlots.filter((b) => !demoUserIds.includes(b.userId));

  const groupPlans = await prisma.groupPlan.findMany({
    include: { participants: true, items: { include: { votes: true } } },
    orderBy: { createdAt: "asc" },
  });
  const fabricatedPlans = groupPlans.filter(
    (p) => (p.creatorUserId && demoUserIds.includes(p.creatorUserId)) || SEEDED_PLAN_SLUGS.includes(p.slug)
  );

  const leads = await prisma.earlyAccessLead.findMany({ where: { email: { in: SEEDED_LEAD_EMAILS } } });
  const searchLogs = await prisma.searchLog.findMany({ where: { queryText: { in: SEEDED_SEARCH_TEXTS }, source: { in: ["AI_CONCIERGE", "SEARCH_BAR"] } } });
  const experiences = await prisma.experienceCatalog.findMany({ select: { id: true, slug: true, rating: true, reviewCount: true, primaryPartnerId: true, cancellationPolicy: true } });
  const itineraries = await prisma.itinerary.findMany({ select: { id: true, slug: true, isLiveVerified: true, userId: true } });

  console.log("=== WILL DELETE ===");
  console.log(`Demo users (${demoUsers.length}):`, demoUsers.map((u) => u.email));
  console.log(`Mock supplier partners (${mockPartners.length}):`, mockPartners.map((p) => p.code));
  console.log(`Fabricated bookings (${fabricatedBookings.length}):`, fabricatedBookings.map((b) => `${b.freezmeBookingCode} ${b.status} ${b.user.email} ${b.partner.code}`));
  console.log(`Seeded live slots (${slots.length}):`, slots.map((s) => `${s.supplierDisplayName} | ${s.slotLabel}`));
  console.log(`Seeded group plans (demo-owned or known seed slugs) (${fabricatedPlans.length}):`, fabricatedPlans.map((p) => `${p.slug} [${p.participants.length} invented participants, ${p.items.reduce((n, i) => n + i.votes.length, 0)} votes]`));
  console.log(`Seeded lead (${leads.length}):`, leads.map((l) => l.email));
  console.log(`Seeded search logs (${searchLogs.length})`);

  console.log("\n=== WILL KEEP (listed so you can see what real data exists) ===");
  const keptPlans = groupPlans.filter((p) => !fabricatedPlans.includes(p));
  console.log(`Other group plans (real, created by visitors) (${keptPlans.length}):`, keptPlans.map((p) => `${p.slug} by ${p.creatorName} (created ${p.createdAt.toISOString().slice(0, 10)}, ${p.participants.length} participants)`));
  console.log(`Real bookings (${realBookingsOnAllSlots.length}):`, realBookingsOnAllSlots.map((b) => `${b.freezmeBookingCode} ${b.status} ${b.user.email}`));
  console.log(`Real users: ${(await prisma.user.count()) - demoUsers.length}, real leads: ${(await prisma.earlyAccessLead.count()) - leads.length}`);
  console.log(`Slots entered by onboarded venues (${venueSlots.length}):`, venueSlots.map((s) => `${s.partner.code}: ${s.supplierDisplayName} | ${s.slotLabel}`));

  console.log("\n=== WILL UPDATE ===");
  console.log(`Catalog experiences (${experiences.length}): rating/reviewCount -> 0 (they were invented), cancellationPolicy -> "All sales are final."`);
  console.log(`  currently showing invented review counts: ${experiences.filter((e) => e.reviewCount > 0).length}`);
  console.log(`  experiences pointing at mock partners (re-pointed to direct-merchant): ${experiences.filter((e) => mockPartnerIds.includes(e.primaryPartnerId)).length}`);
  console.log(`Itineraries claiming "live verified" (reset to false): ${itineraries.filter((i) => i.isLiveVerified).length}; owned by demo users (owner cleared): ${itineraries.filter((i) => i.userId && demoUserIds.includes(i.userId)).length}`);

  if (realBookingsOnSlots.length > 0) {
    console.log("\n!! REFUSING: real customers have bookings on seeded slots:", realBookingsOnSlots.map((b) => `${b.freezmeBookingCode} ${b.user.email}`));
    if (APPLY) process.exit(2);
  }

  if (!APPLY) {
    console.log("\nDry run complete. Nothing was changed. Re-run with --apply to execute.");
    return;
  }

  // ---- Backup before touching anything ----
  const backupDir = path.resolve("scripts/backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `purge-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const backup = {
    takenAt: new Date().toISOString(),
    dbHost,
    demoUsers: await prisma.user.findMany({ where: { id: { in: demoUserIds } } }),
    mockPartners,
    fabricatedBookings: await prisma.booking.findMany({ where: { id: { in: fabricatedBookings.map((b) => b.id) } }, include: { payments: true, refunds: true } }),
    slots: await prisma.liveInventorySlot.findMany({ where: { id: { in: slotIds } } }),
    groupPlans: await prisma.groupPlan.findMany({ where: { id: { in: fabricatedPlans.map((p) => p.id) } }, include: { items: { include: { votes: true } }, participants: true } }),
    leads,
    searchLogs,
    experiences: await prisma.experienceCatalog.findMany({ select: { id: true, rating: true, reviewCount: true, primaryPartnerId: true, cancellationPolicy: true, refundableUntilHours: true } }),
    itineraries,
  };
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log(`\nBackup written: ${backupFile}`);

  const directPartner = await prisma.partnerIntegration.findUnique({ where: { code: "direct-merchant" } });
  if (!directPartner) throw new Error("direct-merchant partner missing; cannot re-point experiences.");

  await prisma.$transaction(
    async (tx) => {
      const fabBookingIds = fabricatedBookings.map((b) => b.id);
      await tx.passportLedger.deleteMany({ where: { OR: [{ userId: { in: demoUserIds } }, { bookingId: { in: fabBookingIds } }] } });
      await tx.refundRecord.deleteMany({ where: { bookingId: { in: fabBookingIds } } });
      await tx.paymentTransaction.deleteMany({ where: { bookingId: { in: fabBookingIds } } });
      await tx.booking.deleteMany({ where: { id: { in: fabBookingIds } } });

      await tx.itineraryStop.updateMany({ where: { slotId: { in: slotIds } }, data: { slotId: null } });
      await tx.liveInventorySlot.deleteMany({ where: { id: { in: slotIds } } });

      const planIds = fabricatedPlans.map((p) => p.id);
      await tx.groupPlanParticipant.deleteMany({ where: { groupPlanId: { in: planIds } } });
      await tx.groupPlanVote.deleteMany({ where: { groupPlanItem: { groupPlanId: { in: planIds } } } });
      await tx.groupPlanItem.deleteMany({ where: { groupPlanId: { in: planIds } } });
      await tx.groupPlan.deleteMany({ where: { id: { in: planIds } } });

      await tx.itinerary.updateMany({ where: { userId: { in: demoUserIds } }, data: { userId: null } });
      await tx.itinerary.updateMany({ where: { isLiveVerified: true }, data: { isLiveVerified: false } });

      await tx.session.deleteMany({ where: { userId: { in: demoUserIds } } });
      await tx.customerPreferenceProfile.deleteMany({ where: { userId: { in: demoUserIds } } });
      await tx.user.deleteMany({ where: { id: { in: demoUserIds } } });

      await tx.experienceCatalog.updateMany({ where: { primaryPartnerId: { in: mockPartnerIds } }, data: { primaryPartnerId: directPartner.id } });
      await tx.partnerIntegration.deleteMany({ where: { id: { in: mockPartnerIds } } });

      await tx.earlyAccessLead.deleteMany({ where: { email: { in: SEEDED_LEAD_EMAILS } } });
      await tx.searchLog.deleteMany({ where: { id: { in: searchLogs.map((s) => s.id) } } });

      await tx.experienceCatalog.updateMany({
        data: { rating: 0, reviewCount: 0, cancellationPolicy: "All sales are final.", refundableUntilHours: 0 },
      });
    },
    { timeout: 60_000 }
  );

  console.log("\nApplied. Post-check:");
  console.log("  demo users left:", await prisma.user.count({ where: { email: { in: DEMO_USER_EMAILS } } }));
  console.log("  mock partners left:", await prisma.partnerIntegration.count({ where: { code: { in: MOCK_PARTNER_CODES } } }));
  console.log("  seeded slots left:", await prisma.liveInventorySlot.count({ where: { partner: { code: { in: SEED_SLOT_PARTNER_CODES } } } }));
  console.log("  venue slots kept:", await prisma.liveInventorySlot.count({ where: { partner: { code: { notIn: SEED_SLOT_PARTNER_CODES } } } }));
  console.log("  experiences with reviews:", await prisma.experienceCatalog.count({ where: { reviewCount: { gt: 0 } } }));
}

main()
  .catch((e) => {
    console.error("Purge failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
