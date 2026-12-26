import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

/**
 * Creates the "manual" real-world records the product needs before any booking can happen:
 * two independent venue partners (each with its own login) and fresh, future, venue-entered inventory.
 * Runs against the LOCAL development database only.
 */
export default async function globalSetup() {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env is optional when DATABASE_URL is already in the environment
  }
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url)) {
    throw new Error("e2e setup refuses to run against a non-local database.");
  }

  const prisma = new PrismaClient();
  try {
    const runId = Date.now().toString(36);
    process.env.E2E_RUN_ID = runId;

    const venueA = await prisma.partnerIntegration.findUniqueOrThrow({ where: { code: "direct-merchant" } });
    const venueB = await prisma.partnerIntegration.upsert({
      where: { code: "e2e-venue-b" },
      update: {},
      create: {
        code: "e2e-venue-b",
        name: "E2E Venue B",
        adapterType: "DIRECT_MERCHANT",
        supplyStage: "STAGE_1_DIRECT",
        status: "ACTIVE",
        commissionBps: 1200,
      },
    });

    const passwordHash = `${crypto.randomBytes(8).toString("hex")}:${crypto.randomBytes(32).toString("hex")}`;
    await prisma.user.upsert({
      where: { email: "e2e-partner-a@example.test" },
      update: { role: "PARTNER", partnerId: venueA.id },
      create: { email: "e2e-partner-a@example.test", name: "E2E Partner A", passwordHash, role: "PARTNER", partnerId: venueA.id },
    });
    await prisma.user.upsert({
      where: { email: "e2e-partner-b@example.test" },
      update: { role: "PARTNER", partnerId: venueB.id },
      create: { email: "e2e-partner-b@example.test", name: "E2E Partner B", passwordHash, role: "PARTNER", partnerId: venueB.id },
    });

    // Fresh venue-entered inventory for the Habitat comedy listing
    const habitat = await prisma.experienceCatalog.findUniqueOrThrow({ where: { freezmeId: "FRZ-MUM-102" } });
    // Crew Saturdays opened by earlier runs (their seats go with them)
    await prisma.crewSlot.deleteMany({ where: { note: { startsWith: "e2e" } } });
    await prisma.booking.deleteMany({ where: { slot: { supplierProductRef: { startsWith: "E2E-" } } } });
    await prisma.liveInventorySlot.deleteMany({ where: { supplierProductRef: { startsWith: "E2E-" } } });
    const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    await prisma.liveInventorySlot.create({
      data: {
        experienceId: habitat.id,
        partnerId: venueA.id,
        supplierDisplayName: "E2E Habitat Box Office",
        supplierProductRef: `E2E-${runId}`,
        slotLabel: "E2E Sat • 8:00 PM Showcase",
        startsAt,
        endsAt: new Date(startsAt.getTime() + 90 * 60 * 1000),
        basePriceInr: 599,
        convenienceFeeInr: 0,
        discountInr: 0,
        finalPriceInr: 599,
        // Enough seats for every purchase in a run, desktop and the three phone/tablet profiles
        availableUnits: 40,
        seatSummary: "Unassigned best-available",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: startsAt,
      },
    });

    // A second venue slot on the same evening, so a ready-made plan has two stops that can be booked together
    const subko = await prisma.experienceCatalog.findUniqueOrThrow({ where: { freezmeId: "FRZ-MUM-101" } });
    const tastingAt = new Date(startsAt.getTime() - 2 * 60 * 60 * 1000);
    await prisma.liveInventorySlot.create({
      data: {
        experienceId: subko.id,
        partnerId: venueA.id,
        supplierDisplayName: "E2E Subko Bar",
        supplierProductRef: `E2E-${runId}-tasting`,
        slotLabel: "E2E Sat • 6:00 PM Tasting",
        startsAt: tastingAt,
        endsAt: new Date(tastingAt.getTime() + 60 * 60 * 1000),
        basePriceInr: 450,
        convenienceFeeInr: 0,
        discountInr: 0,
        finalPriceInr: 450,
        availableUnits: 40,
        seatSummary: "Bar seating",
        bookingChannel: "DIRECT_MERCHANT",
        expiresAt: tastingAt,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}
