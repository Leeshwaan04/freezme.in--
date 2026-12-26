import { NextResponse } from "next/server";
import { CrewSeatStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { HOLDING_STATUSES, seatViewsForUser } from "@/lib/crews/server";

/** "I can't make it": frees the seat for someone else. Only the seat's owner, only before it starts. */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in.", code: "AUTH_REQUIRED" }, { status: 401 });
    }
    const { id } = await context.params;
    const seat = await prisma.crewSeat.findFirst({ where: { id, userId: user.id }, include: { slot: true } });
    if (!seat) {
      return NextResponse.json({ error: "We couldn't find that seat." }, { status: 404 });
    }
    if (seat.slot.startsAt <= new Date()) {
      return NextResponse.json({ error: "This crew has already started." }, { status: 409 });
    }
    if (HOLDING_STATUSES.includes(seat.status)) {
      await prisma.crewSeat.update({ where: { id: seat.id }, data: { status: CrewSeatStatus.CANCELLED } });
      void recordAnalyticsEvent({ eventName: "CREW_SEAT_CANCELLED", path: "/api/crews/seats/cancel", userId: user.id });
    }
    return NextResponse.json({ ok: true, seats: await seatViewsForUser(user.id) });
  } catch (error) {
    console.error("Crew seat cancel failed:", error);
    return NextResponse.json({ error: "Couldn't cancel right now. Please try again." }, { status: 500 });
  }
}
