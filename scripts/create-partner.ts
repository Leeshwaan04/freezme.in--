/**
 * Onboard a real venue after you've verified them (contract / call / site visit).
 *
 *   DATABASE_URL=<target> npx tsx scripts/create-partner.ts --venue "Subko Bandra" --email owner@subko.example --commission-bps 1400
 *
 * Creates (or reuses) the venue's own partner record and a PARTNER login for that email.
 * The venue signs in at /business with a 6-digit email code and adds its own slots; only then
 * can customers pay for that venue's inventory. Run with --dry-run to preview.
 */
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const venue = arg("venue");
  const email = arg("email")?.toLowerCase().trim();
  const commissionBps = Number(arg("commission-bps") ?? 1400);
  const dryRun = process.argv.includes("--dry-run");

  if (!venue || !email || !/^\S+@\S+\.\S+$/.test(email) || !Number.isFinite(commissionBps) || commissionBps < 0 || commissionBps > 5000) {
    console.error('Usage: create-partner.ts --venue "Venue Name" --email owner@venue.com [--commission-bps 1400] [--dry-run]');
    process.exit(1);
  }

  const code = `venue-${venue.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
  const prisma = new PrismaClient();
  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    console.log(`Venue: ${venue}\nPartner code: ${code}\nLogin email: ${email}\nCommission: ${commissionBps / 100}%`);
    if (existingUser && existingUser.role === "ADMIN") throw new Error("That email belongs to an admin account; use a different email for the venue.");
    if (existingUser?.partnerId) console.log("Note: this email is already linked to a venue; it will be re-linked to this one.");
    if (dryRun) return console.log("Dry run: nothing written.");

    const partner = await prisma.partnerIntegration.upsert({
      where: { code },
      update: { name: venue, status: "ACTIVE", commissionBps },
      create: { code, name: venue, adapterType: "DIRECT_MERCHANT", supplyStage: "STAGE_1_DIRECT", status: "ACTIVE", commissionBps, supportsCreateBooking: true },
    });
    const randomHash = `${crypto.randomBytes(16).toString("hex")}:${crypto.randomBytes(64).toString("hex")}`;
    await prisma.user.upsert({
      where: { email },
      update: { role: "PARTNER", partnerId: partner.id },
      create: { email, name: `${venue} (Partner)`, passwordHash: randomHash, role: "PARTNER", partnerId: partner.id },
    });
    console.log("Done. Ask the venue to sign in at /business with that email.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
