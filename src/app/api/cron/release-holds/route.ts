import { NextResponse } from "next/server";
import { archiveAbandonedDodoProducts, releaseExpiredHolds } from "@/lib/bookings/holds";
import { remindUnpaidHolds } from "@/lib/crews/payments";

/**
 * Safety-net sweeper for abandoned checkouts. Availability reads and new holds also release
 * expired holds lazily, so this only guarantees cleanup during quiet periods.
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const released = await releaseExpiredHolds(500);
  const archivedProducts = await archiveAbandonedDodoProducts();
  // Crew seats free themselves when a hold runs out; this sends the one "still want it?" email
  const crewRemindersSent = await remindUnpaidHolds().catch((err) => {
    console.error("Crew unpaid-seat reminders failed:", err);
    return 0;
  });
  return NextResponse.json({ released, archivedProducts, crewRemindersSent });
}
