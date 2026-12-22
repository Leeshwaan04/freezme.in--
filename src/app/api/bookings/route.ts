import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ bookings: [], authenticated: false });
    }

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

    return NextResponse.json({ bookings, authenticated: true });
  } catch (error) {
    console.error("Load bookings failed:", error);
    return NextResponse.json({ error: "Failed to load bookings." }, { status: 500 });
  }
}
