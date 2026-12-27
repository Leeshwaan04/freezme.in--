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
import { isCrewPaymentConfigured } from "@/lib/crews/payments";
import { holdUntil, isHoldingSeat } from "@/lib/crews/rules";
import { crewJoinedEmailHtml, holdingSeatWhere, openSlotWhere, toSeatView } from "@/lib/crews/server";
import type { CrewErrorResponse, CrewJoinResponse } from "@/lib/crews/types";

class SeatRefused extends Error {
  constructor(
    readonly status: number,
    readonly body: CrewErrorResponse
  ) {
    super(body.error);
  }
}

/**
 * Join Freezme Crews: saves the quiz and contact details and, when a Saturday was picked, holds a
 * place on it while the person pays (the next step, /api/crews/seats/[id]/checkout). Joining the
 * list for the next Saturday is free.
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

    if (data.slotId && !isCrewPaymentConfigured()) {
      return NextResponse.json<CrewErrorResponse>(
        {
          error: "Seats can’t be paid for online just yet. Join the list for the next Saturday and we’ll invite you.",
          code: "PAYMENTS_UNAVAILABLE",
        },
        { status: 503 }
      );
    }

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

      const now = new Date();
      const existing = await tx.crewSeat.findUnique({
        where: { slotId_userId: { slotId: slot.id, userId: user.id } },
        include: { payments: true },
      });
      // Already paid for this Saturday: nothing to hold
      if (existing && existing.status !== CrewSeatStatus.HELD && existing.status !== CrewSeatStatus.CANCELLED && existing.status !== CrewSeatStatus.REQUESTED) {
        const taken = await tx.crewSeat.count({ where: { slotId: slot.id, ...holdingSeatWhere(now) } });
        return toSeatView({ ...existing, slot }, taken);
      }
      const others = await tx.crewSeat.count({
        where: { slotId: slot.id, ...holdingSeatWhere(now), ...(existing ? { id: { not: existing.id } } : {}) },
      });
      const alreadyHolding = existing !== null && isHoldingSeat(existing, now);
      if (!alreadyHolding && others >= slot.seats) {
        throw new SeatRefused(409, {
          error: "That Saturday just filled up. Pick another, or join the list for the next one.",
          code: "SLOT_FULL",
        });
      }

      // Hold the place while they pay; asking again just renews the hold
      const hold = { status: CrewSeatStatus.HELD, holdExpiresAt: holdUntil(now), holdReminderSentAt: null };
      const saved = existing
        ? await tx.crewSeat.update({ where: { id: existing.id }, data: hold, include: { payments: true } })
        : await tx.crewSeat.create({ data: { slotId: slot.id, userId: user.id, ...hold }, include: { payments: true } });
      return toSeatView({ ...saved, slot }, others + 1);
    });

    // A held seat's email is the receipt, sent once it's paid; joining the list gets one now
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in").replace(/\/$/, "");
    const delivery =
      isE2ETestMode() || seat
        ? { sent: false }
        : await sendTransactionalEmail({
            to: user.email,
            subject: "You're on the list for a Freezme crew",
            html: crewJoinedEmailHtml({
              firstName: data.firstName,
              areaLabels: data.areas.map((a) => labelFor(CREW_AREAS, a)),
              siteUrl,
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
