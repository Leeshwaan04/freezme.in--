import { NextResponse } from "next/server";
import { CrewSeatStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { isE2ETestMode } from "@/lib/security/mode";
import { CREW_AREAS, labelFor, youngestPossibleAge } from "@/lib/crews/quiz";
import { crewJoinSchema, firstIssueMessage } from "@/lib/crews/schema";
import { HOLDING_STATUSES, crewJoinedEmailHtml, openSlotWhere, toSlotView } from "@/lib/crews/server";
import { formatCrewTime, type CrewErrorResponse, type CrewJoinResponse, type CrewSeatView } from "@/lib/crews/types";

class SeatRefused extends Error {
  constructor(
    readonly status: number,
    readonly body: CrewErrorResponse
  ) {
    super(body.error);
  }
}

/**
 * Join Freezme Crews: saves the quiz and contact details and, when a Saturday was picked,
 * asks for a seat on it. Free: nothing here takes or records a payment.
 */
export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "crews-join", limit: 12, windowMs: 10 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json<CrewErrorResponse>(
        { error: "Please confirm your email first.", code: "AUTH_REQUIRED" },
        { status: 401 }
      );
    }

    const parsed = crewJoinSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json<CrewErrorResponse>(
        { error: firstIssueMessage(parsed.error), code: "INVALID" },
        { status: 400 }
      );
    }
    const data = parsed.data;

    const seat = await prisma.$transaction(async (tx) => {
      const profileData = {
        firstName: data.firstName,
        phone: data.phone,
        birthYear: data.birthYear,
        gender: data.gender,
        areas: data.areas,
        formats: data.formats,
        answers: data.answers,
        friendEmail: data.friendEmail,
        marketingOptIn: data.marketingOptIn,
        rulesAcceptedAt: new Date(),
      };
      await tx.crewProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...profileData },
        update: profileData,
      });
      await tx.user.update({ where: { id: user.id }, data: { phone: data.phone } });

      if (!data.slotId) return null;

      const slot = await tx.crewSlot.findFirst({ where: { id: data.slotId, ...openSlotWhere() } });
      if (!slot) {
        throw new SeatRefused(409, {
          error: "Sign-ups for that Saturday have closed. Pick another, or join the list for the next one.",
          code: "SLOT_CLOSED",
        });
      }
      if (youngestPossibleAge(data.birthYear, slot.startsAt) < slot.minAge) {
        throw new SeatRefused(409, {
          error: `That Saturday is for people aged ${slot.minAge} and over. Pick another one.`,
          code: "AGE_RULE",
        });
      }

      const existing = await tx.crewSeat.findUnique({ where: { slotId_userId: { slotId: slot.id, userId: user.id } } });
      const taken = await tx.crewSeat.count({ where: { slotId: slot.id, status: { in: HOLDING_STATUSES } } });
      const alreadyHolding = existing && HOLDING_STATUSES.includes(existing.status);
      if (!alreadyHolding && taken >= slot.seats) {
        throw new SeatRefused(409, {
          error: "That Saturday just filled up. Pick another, or join the list for the next one.",
          code: "SLOT_FULL",
        });
      }

      const saved = alreadyHolding
        ? existing
        : existing
          ? await tx.crewSeat.update({ where: { id: existing.id }, data: { status: CrewSeatStatus.REQUESTED } })
          : await tx.crewSeat.create({ data: { slotId: slot.id, userId: user.id } });
      const view: CrewSeatView = {
        id: saved.id,
        status: saved.status,
        slot: toSlotView(slot, alreadyHolding ? taken : taken + 1),
      };
      return view;
    });

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in").replace(/\/$/, "");
    const delivery = isE2ETestMode()
      ? { sent: false }
      : await sendTransactionalEmail({
          to: user.email,
          subject: seat ? `You asked for a seat on ${formatCrewTime(seat.slot.startsAt)}` : "You're on the list for a Freezme crew",
          html: crewJoinedEmailHtml({
            firstName: data.firstName,
            seat,
            areaLabels: data.areas.map((a) => labelFor(CREW_AREAS, a)),
            siteUrl,
            whenLabel: seat ? formatCrewTime(seat.slot.startsAt) : null,
          }),
        });

    void recordAnalyticsEvent({
      eventName: "CREW_JOINED",
      path: "/api/crews/join",
      userId: user.id,
      meta: { withSeat: Boolean(seat), areas: data.areas.join(","), duo: Boolean(data.friendEmail) },
    });

    return NextResponse.json<CrewJoinResponse>({ ok: true, seat, emailSent: delivery.sent });
  } catch (error) {
    if (error instanceof SeatRefused) {
      return NextResponse.json<CrewErrorResponse>(error.body, { status: error.status });
    }
    console.error("Crew join failed:", error);
    return NextResponse.json<CrewErrorResponse>(
      { error: "We couldn't save your answers just now. Please try again." },
      { status: 500 }
    );
  }
}
