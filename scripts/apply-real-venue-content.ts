/**
 * Replaces the invented wording on the five real-venue experiences, their pairings and the two
 * curated plans built from them with the checked wording in prisma/real-venues.ts.
 *
 *   DATABASE_URL=<target> npx tsx scripts/apply-real-venue-content.ts          -> DRY RUN (prints the changes)
 *   DATABASE_URL=<target> npx tsx scripts/apply-real-venue-content.ts --apply  -> backs up the rows to JSON, then applies
 *
 * Only text fields change (including a curated plan's prompt). Slugs, prices, images and bookings are left
 * alone. Safe to re-run.
 */
import fs from "fs";
import path from "path";
import { PrismaClient, type Prisma } from "@prisma/client";
import {
  REAL_EDGE_REASONS,
  REAL_ITINERARY_CONTENT,
  REAL_VENUE_CONTENT,
} from "../prisma/real-venues";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

function host(url: string) {
  const m = url.match(/@([^/:?]+)/);
  return m ? m[1] : "unknown";
}

function diff(label: string, before: Record<string, unknown>, after: Record<string, unknown>) {
  const changed = Object.keys(after).filter(
    (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])
  );
  if (changed.length === 0) {
    console.log(`  = ${label}: already up to date`);
    return false;
  }
  console.log(`  ~ ${label}: ${changed.join(", ")}`);
  for (const k of changed) {
    console.log(`      ${k}: ${JSON.stringify(before[k])}`);
    console.log(`      ${" ".repeat(k.length)}→ ${JSON.stringify(after[k])}`);
  }
  return true;
}

async function main() {
  console.log(`\nTarget database host: ${host(process.env.DATABASE_URL ?? "")}`);
  console.log(APPLY ? "MODE: APPLY (will modify data)\n" : "MODE: DRY RUN (no changes)\n");

  const ids = Object.keys(REAL_VENUE_CONTENT);
  const experiences = await prisma.experienceCatalog.findMany({ where: { freezmeId: { in: ids } } });
  const byFreezmeId = new Map(experiences.map((e) => [e.freezmeId, e]));
  const missing = ids.filter((id) => !byFreezmeId.has(id));
  if (missing.length) throw new Error(`Experiences not found: ${missing.join(", ")}`);

  const edgePairs = Object.keys(REAL_EDGE_REASONS).map((key) => {
    const [from, to] = key.split(">");
    return { key, fromId: byFreezmeId.get(from)!.id, toId: byFreezmeId.get(to)!.id };
  });
  const edges = await prisma.experienceGraphEdge.findMany({
    where: { OR: edgePairs.map((p) => ({ fromExperienceId: p.fromId, toExperienceId: p.toId })) },
  });

  const itineraries = await prisma.itinerary.findMany({
    where: { slug: { in: Object.keys(REAL_ITINERARY_CONTENT) } },
    include: { stops: true },
  });

  const ops: Array<() => Prisma.PrismaPromise<unknown>> = [];

  console.log("Experiences:");
  for (const id of ids) {
    const exp = byFreezmeId.get(id)!;
    const next = REAL_VENUE_CONTENT[id];
    if (diff(`${id} ${exp.slug}`, exp as unknown as Record<string, unknown>, { ...next })) {
      ops.push(() => prisma.experienceCatalog.update({ where: { id: exp.id }, data: next }));
    }
  }

  console.log("\nPairings:");
  for (const pair of edgePairs) {
    const edge = edges.find((e) => e.fromExperienceId === pair.fromId && e.toExperienceId === pair.toId);
    if (!edge) {
      console.log(`  - ${pair.key}: no such pairing, skipped`);
      continue;
    }
    const reason = REAL_EDGE_REASONS[pair.key];
    if (diff(pair.key, edge, { reason })) {
      ops.push(() => prisma.experienceGraphEdge.update({ where: { id: edge.id }, data: { reason } }));
    }
  }

  console.log("\nCurated plans:");
  for (const plan of itineraries) {
    const next = REAL_ITINERARY_CONTENT[plan.slug!];
    const planText = { title: next.title, summary: next.summary, ...(next.prompt ? { prompt: next.prompt } : {}) };
    if (diff(plan.slug!, plan, planText)) {
      ops.push(() => prisma.itinerary.update({ where: { id: plan.id }, data: planText }));
    }
    for (const stop of plan.stops) {
      const s = next.stops[stop.stepOrder];
      if (!s) continue;
      if (diff(`${plan.slug} stop ${stop.stepOrder}`, stop, { ...s })) {
        ops.push(() => prisma.itineraryStop.update({ where: { id: stop.id }, data: s }));
      }
    }
  }
  const missingPlans = Object.keys(REAL_ITINERARY_CONTENT).filter(
    (slug) => !itineraries.some((p) => p.slug === slug)
  );
  for (const slug of missingPlans) console.log(`  - ${slug}: not found, skipped`);

  console.log(`\n${ops.length} row(s) to update.`);
  if (!APPLY || ops.length === 0) {
    if (!APPLY) console.log("Dry run only. Re-run with --apply to write.");
    return;
  }

  const backupDir = path.resolve("scripts/backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(
    backupDir,
    `real-venue-content-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
  );
  fs.writeFileSync(backupFile, JSON.stringify({ experiences, edges, itineraries }, null, 2), { mode: 0o600 });
  console.log(`Backup written: ${backupFile}`);

  // Prisma's batch transaction: every update lands, or none does
  await prisma.$transaction(ops.map((op) => op()));
  console.log("Applied.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
