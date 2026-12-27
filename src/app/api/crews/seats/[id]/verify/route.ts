import { NextResponse } from "next/server";
import { z } from "zod";
import { CrewSeatStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CREW_AREAS, labelFor } from "@/lib/crews/quiz";
import { CrewPaymentError, confirmCrewSeatPayment, latestPaymentIdForSeat } from "@/lib/crews/payments";
import { seatViewsForUser } from "@/lib/crews/server";
import type { CrewErrorResponse, CrewPaymentOutcome, CrewVerifyResponse } from "@/lib/crews/types";

const bodySchema = z.object({ paymentId: z.string().trim().min(4).max(120).optional() }).catch({});

/**
 * Back from Dodo's checkout: checks the payment with Dodo (never trusting the address bar) and
 * confirms the seat if it's paid. The webhook does the same, so whichever arrives first wins.
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json<CrewErrorResponse>({ error: "Please sign in.", code: "AUTH_REQUIRED" }, { status: 401 });
    }
    const { id } = await context.params;
    const seat = await prisma.crewSeat.findFirst({ where: { id, userId: user.id } });
    if (!seat) {
      return NextResponse.json<CrewErrorResponse>({ error: "We couldn\u2019t find that seat.", code: "NOT_FOUND" }, { status: 404 });
    }
    const body = bodySchema.parse(await req.json().catch(() => ({})));

    let outcome: CrewPaymentOutcome = "pending";
    let emailSent = false;
    if (seat.status === CrewSeatStatus.CONFIRMED) {
      outcome = "confirmed";
    } else {
      const paymentId = body.paymentId ?? (await latestPaymentIdForSeat(seat.id));
      if (paymentId) {
        const result = await confirmCrewSeatPayment({ paymentId, userId: user.id, seatId: seat.id });
        outcome = result.outcome;
        emailSent = result.emailSent;
      }
    }

    const [profile, seats] = await Promise.all([
      prisma.crewProfile.findUnique({ where: { userId: user.id }, select: { firstName: true, areas: true } }),
      seatViewsForUser(user.id),
    ]);
    return NextResponse.json<CrewVerifyResponse>({
      outcome,
      seat: seats.find((s) => s.id === seat.id) ?? null,
      firstName: profile?.firstName ?? user.name ?? "",
      areaLabels: (profile?.areas ?? []).map((a) => labelFor(CREW_AREAS, a)),
      email: user.email,
      emailSent,
    });
  } catch (error) {
    if (error instanceof CrewPaymentError) {
      return NextResponse.json<CrewErrorResponse>({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("Crew seat payment check failed:", error);
    return NextResponse.json<CrewErrorResponse>(
      { error: "We couldn\u2019t check your payment just now. Please try again." },
      { status: 500 }
    );
  }
}
