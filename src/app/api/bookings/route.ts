import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { toCustomerBooking } from "@/lib/bookings/serialize";
import { releaseExpiredHolds } from "@/lib/bookings/holds";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ bookings: [], authenticated: false });
    }

    await releaseExpiredHolds().catch(() => 0);
    const bookings = await prisma.booking.findMany({
      where: { userId: user.id },
      include: {
        experience: true,
        slot: true,
        partner: true,
        payments: true,
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ bookings: bookings.map(toCustomerBooking), authenticated: true });
  } catch (error) {
    console.error("Load bookings failed:", error);
    return NextResponse.json({ error: "Failed to load bookings." }, { status: 500 });
  }
}
