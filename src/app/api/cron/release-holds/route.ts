import { NextResponse } from "next/server";
import { archiveAbandonedDodoProducts, releaseExpiredHolds } from "@/lib/bookings/holds";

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
  return NextResponse.json({ released, archivedProducts });
}
