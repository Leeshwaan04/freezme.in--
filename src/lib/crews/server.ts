import { CrewPaymentStatus, CrewSeatStatus, type CrewPayment, type CrewSeat, type CrewSlot, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { CREW_AREAS, CREW_FORMATS, labelFor } from "@/lib/crews/quiz";
import type { CrewProfileView, CrewSeatPaymentView, CrewSeatView, CrewSlotView } from "@/lib/crews/types";

/** Sign-ups for a Saturday close this long before it starts, so crews can be put together and revealed. */
export const CREW_SIGNUP_CLOSES_HOURS = 48;

/**
 * Seats that take one of a Saturday's places: confirmed (paid), asked for by hand, or held while
 * the person pays and still inside the hold. A hold that ran out frees the place by itself.
 */
export function holdingSeatWhere(now: Date = new Date()): Prisma.CrewSeatWhereInput {
  return {
    OR: [
      { status: { in: [CrewSeatStatus.REQUESTED, CrewSeatStatus.CONFIRMED] } },
      { status: CrewSeatStatus.HELD, holdExpiresAt: { gt: now } },
    ],
  };
}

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
    where: { slotId: { in: slotIds }, ...holdingSeatWhere() },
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

/** The payment that settled a seat (paid, or refunded), not checkouts that were opened and left. */
function paymentView(payments: CrewPayment[] | undefined): CrewSeatPaymentView | null {
  const settled = (payments ?? [])
    .filter((p) => p.status !== CrewPaymentStatus.PENDING)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return settled ? { status: settled.status as CrewSeatPaymentView["status"], amountInr: settled.amountInr } : null;
}

export function toSeatView(seat: CrewSeat & { slot: CrewSlot; payments?: CrewPayment[] }, taken: number): CrewSeatView {
  return {
    id: seat.id,
    status: seat.status,
    holdExpiresAt: seat.status === CrewSeatStatus.HELD && seat.holdExpiresAt ? seat.holdExpiresAt.toISOString() : null,
    payment: paymentView(seat.payments),
    slot: toSlotView(seat.slot, taken),
  };
}

export async function seatViewsForUser(userId: string): Promise<CrewSeatView[]> {
  const seats = await prisma.crewSeat.findMany({
    where: { userId, slot: { startsAt: { gt: new Date(Date.now() - 12 * 60 * 60 * 1000) } } },
    include: { slot: true, payments: true },
    orderBy: { slot: { startsAt: "asc" } },
  });
  const taken = await takenBySlot(seats.map((s) => s.slotId));
  return seats.map((s) => toSeatView(s, taken.get(s.slotId) ?? 0));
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

function emailShell(heading: string, paragraphs: string[]): string {
  return `<div style="font-family:sans-serif;max-width:520px;padding:16px;color:#141312;line-height:1.5;">
  <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D94E28;margin:0 0 8px;"><strong>FREEZME CREWS</strong></p>
  <h2 style="margin:0 0 12px;font-weight:600;">${heading}</h2>
  ${paragraphs.map((p) => `<p style="font-size:15px;margin:0 0 12px;">${p}</p>`).join("\n  ")}
  <p style="font-size:13px;color:#5A544C;margin:16px 0 0;">You're getting this because you joined Freezme Crews at freezme.in.</p>
</div>`;
}

const WHAT_NEXT =
  "What happens next: we put crews of six together from everyone's answers. We'll message you on WhatsApp and email with your crew's first names and the place a day before. At the venue, everyone pays for what they order.";

function seatLine(seat: CrewSeatView, whenLabel: string): string {
  return `<strong>${escapeHtml(seat.slot.formatLabel)}</strong> in <strong>${escapeHtml(seat.slot.areaLabel)}</strong> on <strong>${escapeHtml(whenLabel)}</strong>`;
}

/** The "you're on the list" email, for people who joined without picking a Saturday. */
export function crewJoinedEmailHtml(params: { firstName: string; areaLabels: string[]; siteUrl: string }): string {
  return emailShell(`You're in, ${escapeHtml(params.firstName)}.`, [
    `You're on the list for the next Saturday crew in <strong>${escapeHtml(params.areaLabels.join(", "))}</strong>. When one opens, we'll invite you; you pay for a seat (${CREW_SEAT_PRICE_LABEL}, all taxes included) when you pick it.`,
    WHAT_NEXT,
  ]);
}

/** Sent once a seat's payment clears: the seat is confirmed. */
export function crewSeatPaidEmailHtml(params: {
  firstName: string;
  seat: CrewSeatView;
  whenLabel: string;
  siteUrl: string;
  paymentId: string;
}): string {
  return emailShell(`Your seat is confirmed, ${escapeHtml(params.firstName)}.`, [
    `You're coming to ${seatLine(params.seat, params.whenLabel)}.`,
    `Paid: <strong>${CREW_SEAT_PRICE_LABEL}</strong>, all taxes included. Payment reference: ${escapeHtml(params.paymentId)}. Your bank or card statement may show Dodo Payments, who process the payment for us.`,
    WHAT_NEXT,
    `Can't make it? Free your seat from <a href="${params.siteUrl}/my-crew" style="color:#D94E28;">your crew page</a>. At least ${CREW_REFUND_CUTOFF_HOURS} hours before the Saturday, the ${CREW_SEAT_PRICE_LABEL} is refunded in full once our team approves it.`,
  ]);
}

/** Sent once when a held seat wasn't paid for in time and the Saturday still has places. */
export function crewSeatUnpaidEmailHtml(params: { firstName: string; seat: CrewSeatView; whenLabel: string; siteUrl: string }): string {
  return emailShell(`Still want your seat, ${escapeHtml(params.firstName)}?`, [
    `You picked ${seatLine(params.seat, params.whenLabel)}, but the payment didn't go through, so we let the seat go.`,
    `There are still places. Pay ${CREW_SEAT_PRICE_LABEL} from <a href="${params.siteUrl}/my-crew" style="color:#D94E28;">your crew page</a> to take one.`,
  ]);
}

export type CrewRefundWhy = "cancelled" | "no_place" | "by_us";

/**
 * Emails about a crew seat's refund. Every refund waits for an admin to approve it:
 * "requested" when it's due, "started" once approved, "declined" if an admin says no.
 */
export function crewSeatRefundEmailHtml(params: {
  firstName: string;
  seat: CrewSeatView;
  whenLabel: string;
  why: CrewRefundWhy;
  stage: "requested" | "started" | "declined";
  supportEmail: string;
}): string {
  const where = seatLine(params.seat, params.whenLabel);
  const name = escapeHtml(params.firstName);
  const support = `<a href="mailto:${escapeHtml(params.supportEmail)}" style="color:#D94E28;">${escapeHtml(params.supportEmail)}</a>`;
  if (params.stage === "declined") {
    return emailShell(`About your refund, ${name}.`, [
      `We looked at the refund for your seat at ${where} and couldn't approve it, so the ${CREW_SEAT_PRICE_LABEL} stays paid.`,
      `If you think that's a mistake, write to us at ${support} and we'll look again.`,
    ]);
  }
  const what =
    params.why === "cancelled"
      ? `You freed your seat at ${where} at least ${CREW_REFUND_CUTOFF_HOURS} hours before, so your ${CREW_SEAT_PRICE_LABEL} is refunded in full.`
      : params.why === "no_place"
        ? `Your payment for ${where} came through after the Saturday had filled up, so we couldn't keep a seat for you. Your ${CREW_SEAT_PRICE_LABEL} is refunded in full.`
        : `We're sorry: we couldn't keep your seat at ${where}. Your ${CREW_SEAT_PRICE_LABEL} is refunded in full.`;
  if (params.stage === "requested") {
    return emailShell(`Your refund is with our team, ${name}.`, [
      what,
      "Our team approves every refund before it goes out. We'll email you again once it's on its way back to the account you paid from.",
    ]);
  }
  return emailShell(`Your refund is on its way, ${name}.`, [
    what,
    "Our team has approved it, and Dodo Payments is sending it back to the account you paid from.",
  ]);
}
