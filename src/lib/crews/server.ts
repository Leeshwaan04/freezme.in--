import { CrewSeatStatus, type CrewSlot, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { CREW_AREAS, CREW_FORMATS, labelFor } from "@/lib/crews/quiz";
import type { CrewProfileView, CrewSeatView, CrewSlotView } from "@/lib/crews/types";

/** Sign-ups for a Saturday close this long before it starts, so crews can be put together and revealed. */
export const CREW_SIGNUP_CLOSES_HOURS = 48;

/** Seats that count against a slot's capacity. */
export const HOLDING_STATUSES: CrewSeatStatus[] = [CrewSeatStatus.REQUESTED, CrewSeatStatus.CONFIRMED];

export function signupCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() + CREW_SIGNUP_CLOSES_HOURS * 60 * 60 * 1000);
}

/** Slots people can still ask a seat for (capacity is checked separately). */
export function openSlotWhere(now: Date = new Date()): Prisma.CrewSlotWhereInput {
  return { isOpen: true, startsAt: { gt: signupCutoff(now) } };
}

export function toSlotView(slot: CrewSlot, taken: number): CrewSlotView {
  return {
    id: slot.id,
    startsAt: slot.startsAt.toISOString(),
    area: slot.area,
    areaLabel: labelFor(CREW_AREAS, slot.area),
    format: slot.format,
    formatLabel: labelFor(CREW_FORMATS, slot.format),
    note: slot.note,
    seatsLeft: Math.max(0, slot.seats - taken),
    minAge: slot.minAge,
  };
}

async function takenBySlot(slotIds: string[]): Promise<Map<string, number>> {
  if (slotIds.length === 0) return new Map();
  const groups = await prisma.crewSeat.groupBy({
    by: ["slotId"],
    where: { slotId: { in: slotIds }, status: { in: HOLDING_STATUSES } },
    _count: { _all: true },
  });
  return new Map(groups.map((g) => [g.slotId, g._count._all]));
}

/** Upcoming Saturdays with seats left, soonest first. */
export async function listOpenSlots(limit = 12): Promise<CrewSlotView[]> {
  const slots = await prisma.crewSlot.findMany({
    where: openSlotWhere(),
    orderBy: { startsAt: "asc" },
    take: limit * 2,
  });
  const taken = await takenBySlot(slots.map((s) => s.id));
  return slots
    .map((s) => toSlotView(s, taken.get(s.id) ?? 0))
    .filter((s) => s.seatsLeft > 0)
    .slice(0, limit);
}

export async function seatViewsForUser(userId: string): Promise<CrewSeatView[]> {
  const seats = await prisma.crewSeat.findMany({
    where: { userId, slot: { startsAt: { gt: new Date(Date.now() - 12 * 60 * 60 * 1000) } } },
    include: { slot: true },
    orderBy: { slot: { startsAt: "asc" } },
  });
  const taken = await takenBySlot(seats.map((s) => s.slotId));
  return seats.map((s) => ({
    id: s.id,
    status: s.status,
    slot: toSlotView(s.slot, taken.get(s.slotId) ?? 0),
  }));
}

export function toProfileView(p: {
  firstName: string;
  areas: string[];
  formats: string[];
  phone: string;
  friendEmail: string | null;
}): CrewProfileView {
  return {
    firstName: p.firstName,
    areas: p.areas,
    formats: p.formats,
    phoneLast4: p.phone.slice(-4),
    friendEmail: p.friendEmail,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** The "you're on the list" email. Plain and honest about what happens next. */
export function crewJoinedEmailHtml(params: {
  firstName: string;
  seat: CrewSeatView | null;
  areaLabels: string[];
  siteUrl: string;
  whenLabel: string | null;
}): string {
  const name = escapeHtml(params.firstName);
  const what = params.seat
    ? `You asked for a seat at <strong>${escapeHtml(params.seat.slot.formatLabel)}</strong> in <strong>${escapeHtml(
        params.seat.slot.areaLabel
      )}</strong> on <strong>${escapeHtml(params.whenLabel ?? "")}</strong>.`
    : `You're on the list for the next Saturday crew in <strong>${escapeHtml(params.areaLabels.join(", "))}</strong>.`;
  return `<div style="font-family:sans-serif;max-width:520px;padding:16px;color:#141312;line-height:1.5;">
  <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D94E28;margin:0 0 8px;"><strong>FREEZME CREWS</strong></p>
  <h2 style="margin:0 0 12px;font-weight:600;">You're in, ${name}.</h2>
  <p style="font-size:15px;margin:0 0 12px;">${what}</p>
  ${
    params.seat
      ? `<p style="font-size:15px;margin:0 0 12px;">We'll send you a secure payment link for your seat (${CREW_SEAT_PRICE_LABEL}, all taxes included). Your seat is confirmed once it's paid.</p>`
      : ""
  }
  <p style="font-size:15px;margin:0 0 12px;">What happens next: we put crews of six together from everyone's answers. We'll message you on WhatsApp and email with your crew's first names and the place a day before. At the venue, everyone pays for what they order.</p>
  <p style="font-size:15px;margin:0 0 12px;">Can't make it? Let us know from <a href="${params.siteUrl}/my-crew" style="color:#D94E28;">your crew page</a> so someone else can have the seat.</p>
  <p style="font-size:13px;color:#5A544C;margin:16px 0 0;">You're getting this because you joined Freezme Crews at freezme.in.</p>
</div>`;
}
