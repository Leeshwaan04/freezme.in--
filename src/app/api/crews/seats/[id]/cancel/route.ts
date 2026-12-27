import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CrewPaymentError, freeCrewSeat } from "@/lib/crews/payments";
import { seatViewsForUser } from "@/lib/crews/server";
import type { CrewCancelResponse, CrewErrorResponse } from "@/lib/crews/types";

/**
 * "I can't make it": frees the seat for someone else. Only the seat's owner, only before it starts.
 * A paid seat freed at least 48 hours before the Saturday is refunded in full.
 */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json<CrewErrorResponse>({ error: "Please sign in.", code: "AUTH_REQUIRED" }, { status: 401 });
    }
    const { id } = await context.params;
    const refund = await freeCrewSeat({ seatId: id, userId: user.id });
    return NextResponse.json<CrewCancelResponse>({ ok: true, seats: await seatViewsForUser(user.id), refund });
  } catch (error) {
    if (error instanceof CrewPaymentError) {
      return NextResponse.json<CrewErrorResponse>({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("Crew seat cancel failed:", error);
    return NextResponse.json<CrewErrorResponse>({ error: "Couldn't cancel right now. Please try again." }, { status: 500 });
  }
}
