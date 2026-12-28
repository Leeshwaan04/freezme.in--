import { NextResponse } from "next/server";
import { z } from "zod";
import { CrewSeatStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CREW_AREAS, CREW_DRINKS_MIN_AGE, CREW_FORMATS, CREW_MIN_AGE } from "@/lib/crews/quiz";
import { CrewPaymentError, approveCrewRefund, declineCrewRefund, listCrewRefundRequests, refundSeatByTeam } from "@/lib/crews/payments";
import { isHoldingSeat } from "@/lib/crews/rules";
import { toSlotView } from "@/lib/crews/server";

/** Admin only: every Saturday with its headcount, and everyone who joined, for matching by hand. */

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_SLOT"),
    /** ISO time with an offset, e.g. 2027-01-09T11:00:00+05:30. */
    startsAt: z.string().datetime({ offset: true }),
    area: z.enum(CREW_AREAS.map((a) => a.id) as [string, ...string[]]),
    format: z.enum(CREW_FORMATS.map((f) => f.id) as [string, ...string[]]),
    seats: z.number().int().min(4).max(120).default(24),
    minAge: z.number().int().min(CREW_MIN_AGE).max(40).optional(),
    note: z.string().trim().max(140).optional(),
  }),
  z.object({ action: z.literal("SET_SLOT_OPEN"), slotId: z.string().min(1), isOpen: z.boolean() }),
  /** Full refund by us: couldn't place them, or the Saturday was cancelled or moved. Frees the seat. */
  z.object({ action: z.literal("REFUND_SEAT"), seatId: z.string().min(1) }),
  /** Every refund a member is due waits here: approving sends it to Dodo, declining keeps the money paid. */
  z.object({ action: z.literal("APPROVE_REFUND"), paymentRowId: z.string().min(1) }),
  z.object({ action: z.literal("DECLINE_REFUND"), paymentRowId: z.string().min(1) }),
  z.object({
    action: z.literal("SET_SEAT_STATUS"),
    seatId: z.string().min(1),
    status: z.enum(["REQUESTED", "CONFIRMED", "CANCELLED", "ATTENDED", "NO_SHOW"]),
  }),
]);

async function requireAdmin(): Promise<{ refused: NextResponse } | { refused: null; email: string }> {
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (user.role !== "ADMIN") return { refused: NextResponse.json({ error: "Admin role required." }, { status: 403 }) };
  return { refused: null, email: user.email ?? user.id };
}

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (admin.refused) return admin.refused;

    const [slots, profiles, refundRequests] = await Promise.all([
      prisma.crewSlot.findMany({
        where: { startsAt: { gt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        include: {
          crewSeats: {
            include: {
              user: { select: { email: true, crewProfile: true } },
              payments: { where: { status: { not: "PENDING" } }, orderBy: { createdAt: "desc" }, take: 1 },
            },
          },
        },
        orderBy: { startsAt: "asc" },
      }),
      prisma.crewProfile.findMany({
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      listCrewRefundRequests(),
    ]);

    return NextResponse.json({
      refundRequests,
      slots: slots.map((slot) => ({
        ...toSlotView(slot, slot.crewSeats.filter((s) => isHoldingSeat(s)).length),
        isOpen: slot.isOpen,
        seats: slot.seats,
        people: slot.crewSeats.map((seat) => ({
          seatId: seat.id,
          status: seat.status,
          holdExpiresAt: seat.holdExpiresAt?.toISOString() ?? null,
          payment: seat.payments[0] ? { status: seat.payments[0].status, amountInr: seat.payments[0].amountInr } : null,
          email: seat.user.email,
          firstName: seat.user.crewProfile?.firstName ?? null,
          gender: seat.user.crewProfile?.gender ?? null,
          birthYear: seat.user.crewProfile?.birthYear ?? null,
          phone: seat.user.crewProfile?.phone ?? null,
        })),
      })),
      people: profiles.map((p) => ({
        email: p.user.email,
        firstName: p.firstName,
        phone: p.phone,
        birthYear: p.birthYear,
        gender: p.gender,
        areas: p.areas,
        formats: p.formats,
        answers: p.answers,
        friendEmail: p.friendEmail,
        marketingOptIn: p.marketingOptIn,
        joinedAt: p.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Admin crews failed:", error);
    return NextResponse.json({ error: "Couldn't load crews." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (admin.refused) return admin.refused;

    const parsed = actionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
    }
    const a = parsed.data;

    if (a.action === "CREATE_SLOT") {
      const startsAt = new Date(a.startsAt);
      if (startsAt <= new Date()) {
        return NextResponse.json({ error: "Pick a time in the future." }, { status: 400 });
      }
      const slot = await prisma.crewSlot.create({
        data: {
          startsAt,
          area: a.area,
          format: a.format,
          seats: a.seats,
          // Rooftop crews are where drinks are likely, so they default to 25+.
          minAge: a.minAge ?? (a.format === "rooftop" ? CREW_DRINKS_MIN_AGE : CREW_MIN_AGE),
          note: a.note || null,
        },
      });
      return NextResponse.json({ ok: true, slotId: slot.id });
    }

    if (a.action === "SET_SLOT_OPEN") {
      await prisma.crewSlot.update({ where: { id: a.slotId }, data: { isOpen: a.isOpen } });
      return NextResponse.json({ ok: true });
    }

    const dodoRefused = () =>
      NextResponse.json({ error: "Dodo didn't accept the refund. Refund it by hand in the Dodo dashboard." }, { status: 502 });
    const alreadyDecided = () =>
      NextResponse.json({ error: "Someone already approved or declined this refund. The page is up to date now." }, { status: 409 });

    if (a.action === "REFUND_SEAT") {
      try {
        const refund = await refundSeatByTeam({ seatId: a.seatId, adminEmail: admin.email });
        if (refund === "failed") return dodoRefused();
        return NextResponse.json({ ok: true, refund });
      } catch (err) {
        if (err instanceof CrewPaymentError) return NextResponse.json({ error: err.message }, { status: err.status });
        throw err;
      }
    }

    if (a.action === "APPROVE_REFUND") {
      const refund = await approveCrewRefund({ paymentRowId: a.paymentRowId, adminEmail: admin.email });
      if (refund === "already") return alreadyDecided();
      if (refund === "failed") return dodoRefused();
      return NextResponse.json({ ok: true, refund });
    }

    if (a.action === "DECLINE_REFUND") {
      const refund = await declineCrewRefund({ paymentRowId: a.paymentRowId, adminEmail: admin.email });
      if (refund === "already") return alreadyDecided();
      return NextResponse.json({ ok: true, refund });
    }

    await prisma.crewSeat.update({ where: { id: a.seatId }, data: { status: a.status as CrewSeatStatus } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin crews action failed:", error);
    return NextResponse.json({ error: "That change didn't save." }, { status: 500 });
  }
}
