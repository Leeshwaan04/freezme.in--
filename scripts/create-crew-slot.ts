/**
 * Open a Saturday for Freezme Crews.
 *
 *   npx tsx scripts/create-crew-slot.ts --date 2027-01-09 --time 11:00 --area bandra-khar --format coffee
 *   ... add --apply to write it; without it this only prints what it would create.
 *
 * Options: --seats 24 (default) · --min-age 18 (25 for rooftop) · --note "text shown to guests"
 * Times are Mumbai time. The same can be done from /admin/crews.
 */
import { PrismaClient } from "@prisma/client";
import { CREW_AREAS, CREW_DRINKS_MIN_AGE, CREW_FORMATS, CREW_MIN_AGE } from "../src/lib/crews/quiz";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const date = arg("date") ?? fail("Missing --date YYYY-MM-DD");
  const time = arg("time") ?? fail("Missing --time HH:MM (Mumbai time)");
  const area = arg("area") ?? fail(`Missing --area (${CREW_AREAS.map((a) => a.id).join(", ")})`);
  const format = arg("format") ?? fail(`Missing --format (${CREW_FORMATS.map((f) => f.id).join(", ")})`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) fail("Use --date YYYY-MM-DD and --time HH:MM");
  if (!CREW_AREAS.some((a) => a.id === area)) fail(`Unknown area "${area}"`);
  if (!CREW_FORMATS.some((f) => f.id === format)) fail(`Unknown format "${format}"`);

  const startsAt = new Date(`${date}T${time}:00+05:30`);
  if (Number.isNaN(startsAt.getTime())) fail("That date or time doesn't exist.");
  if (startsAt <= new Date()) fail("That time has already passed.");
  if (startsAt.getUTCDay() !== 6 && new Date(startsAt.getTime() + 5.5 * 3600_000).getUTCDay() !== 6) {
    console.warn("Note: that date is not a Saturday in Mumbai.");
  }
  const seats = Number(arg("seats") ?? 24);
  const minAge = Number(arg("min-age") ?? (format === "rooftop" ? CREW_DRINKS_MIN_AGE : CREW_MIN_AGE));
  if (!Number.isInteger(seats) || seats < 4 || seats > 120) fail("--seats must be 4–120");
  if (!Number.isInteger(minAge) || minAge < CREW_MIN_AGE) fail("--min-age must be 18 or more");
  const note = arg("note") ?? null;

  const data = { startsAt, area, format, seats, minAge, note };
  console.log("Slot:", { ...data, startsAt: `${date} ${time} Mumbai (${startsAt.toISOString()})` });
  if (!process.argv.includes("--apply")) {
    console.log("Dry run. Add --apply to create it.");
    return;
  }
  const prisma = new PrismaClient();
  try {
    const slot = await prisma.crewSlot.create({ data });
    console.log("Created", slot.id);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
