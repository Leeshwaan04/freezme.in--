/**
 * Checks the coupon codes the site advertises (FREEZME200 in the lead-capture strip and emails,
 * MUMBAI15 in the waitlist email) still work, so a visitor never types an advertised code and gets "invalid".
 *
 *   npx tsx scripts/check-coupons.ts                               -> read-only report (changes nothing)
 *   npx tsx scripts/check-coupons.ts --extend-until 2027-12-31     -> moves the advertised codes' expiry to that date
 *                                                                     (never shortens it) and re-activates them
 *
 * Uses DATABASE_URL from the environment or .env. Prints the database host, never its credentials.
 */
import { PrismaClient } from "@prisma/client";

try {
  process.loadEnvFile(".env");
} catch {
  // environment may already be set
}

const ADVERTISED = ["FREEZME200", "MUMBAI15"];
const WARN_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function dbHost() {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "(DATABASE_URL not set)";
  }
}

async function main() {
  const extendArg = arg("extend-until");
  let extendUntil: Date | null = null;
  if (extendArg) {
    extendUntil = new Date(`${extendArg}T23:59:59+05:30`);
    if (Number.isNaN(extendUntil.getTime()) || extendUntil.getTime() <= Date.now()) {
      console.error("--extend-until needs a future date, like 2027-12-31.");
      process.exit(1);
    }
  }

  console.log(`Database: ${dbHost()}\n`);
  const prisma = new PrismaClient();
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { code: "asc" } });
    const now = Date.now();
    const problems: string[] = [];

    for (const c of coupons) {
      const daysLeft = Math.floor((c.expiresAt.getTime() - now) / DAY_MS);
      const state = !c.isActive ? "INACTIVE" : daysLeft < 0 ? "EXPIRED" : `${daysLeft} days left`;
      const discount = c.discountType === "PERCENT" ? `${c.discountValue}% (up to ₹${c.maxDiscountInr})` : `₹${c.discountValue}`;
      const advertised = ADVERTISED.includes(c.code) ? " [advertised]" : "";
      console.log(
        `${c.code.padEnd(12)} ${discount.padEnd(18)} min ₹${String(c.minSpendInr).padEnd(6)} expires ${c.expiresAt.toISOString().slice(0, 10)}  ${state}${advertised}`,
      );
    }

    for (const code of ADVERTISED) {
      const c = coupons.find((x) => x.code === code);
      if (!c) problems.push(`${code} is advertised on the site but does not exist in this database.`);
      else if (!c.isActive) problems.push(`${code} is advertised but switched off.`);
      else if (c.expiresAt.getTime() < now) problems.push(`${code} is advertised but expired on ${c.expiresAt.toISOString().slice(0, 10)}.`);
      else if (c.expiresAt.getTime() - now < WARN_DAYS * DAY_MS) problems.push(`${code} expires within ${WARN_DAYS} days.`);
    }

    if (extendUntil) {
      console.log("");
      for (const code of ADVERTISED) {
        const c = coupons.find((x) => x.code === code);
        if (!c) {
          console.log(`${code}: not in this database, so nothing to extend. Create it before advertising it.`);
          continue;
        }
        const expiresAt = c.expiresAt.getTime() > extendUntil.getTime() ? c.expiresAt : extendUntil;
        await prisma.coupon.update({ where: { id: c.id }, data: { expiresAt, isActive: true } });
        console.log(`${code}: now active until ${expiresAt.toISOString().slice(0, 10)}.`);
      }
      return;
    }

    console.log("");
    if (problems.length === 0) {
      console.log("Advertised codes are active and not about to expire.");
    } else {
      for (const p of problems) console.log(`PROBLEM: ${p}`);
      console.log("\nFix with: npx tsx scripts/check-coupons.ts --extend-until YYYY-MM-DD");
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
