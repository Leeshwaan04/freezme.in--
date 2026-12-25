import { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { evaluateCoupon } from "@/lib/bookings/coupons";
import { releaseHoldForUser } from "@/lib/bookings/holds";
import { initiateBookingHold } from "@/lib/bookings/orchestrator";
import { MAX_BOOKINGS_PER_CHECKOUT } from "@/lib/payments/dodo-booking";

export interface PlanStopRequest {
  slotId: string;
  quantity: number;
}

/** A problem with one stop that the customer can act on (pick another slot, drop the coupon). */
export class PlanHoldError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanHoldError";
  }
}

/**
 * Holds seats for every bookable stop of a plan so they can be paid for in one go.
 * All or nothing: if any stop can't be held, the stops already held are released straight away.
 * A coupon goes on the stop where it is worth the most (the largest subtotal), as on a single booking.
 */
export async function holdPlanStops(input: {
  userId: string;
  idempotencyKey: string;
  stops: PlanStopRequest[];
  couponCode?: string;
}) {
  const { stops } = input;
  if (stops.length === 0) throw new PlanHoldError("Pick at least one stop to book.");
  if (stops.length > MAX_BOOKINGS_PER_CHECKOUT) {
    throw new PlanHoldError(`A plan can book up to ${MAX_BOOKINGS_PER_CHECKOUT} stops at once.`);
  }
  if (new Set(stops.map((s) => s.slotId)).size !== stops.length) {
    throw new PlanHoldError("The same slot is in this plan twice.");
  }

  const slots = await prisma.liveInventorySlot.findMany({
    where: { id: { in: stops.map((s) => s.slotId) } },
    select: { id: true, basePriceInr: true, experience: { select: { title: true } } },
  });
  const slotById = new Map(slots.map((s) => [s.id, s]));
  const missing = stops.find((s) => !slotById.has(s.slotId));
  if (missing) throw new PlanHoldError("One of the slots in this plan is no longer available. Refresh and try again.");

  const code = input.couponCode?.trim();
  let couponIndex = -1;
  if (code) {
    const subtotals = stops.map((s) => slotById.get(s.slotId)!.basePriceInr * s.quantity);
    couponIndex = subtotals.indexOf(Math.max(...subtotals));
    // Check before anything is held, so a bad code never leaves half a plan behind
    const evaluation = await evaluateCoupon({ code, subtotalInr: subtotals[couponIndex], userId: input.userId });
    if (!evaluation.ok) throw new PlanHoldError(evaluation.error ?? "Coupon could not be applied.");
  }

  const held: Awaited<ReturnType<typeof initiateBookingHold>>["booking"][] = [];
  try {
    for (const [index, stop] of stops.entries()) {
      try {
        const { booking } = await initiateBookingHold({
          idempotencyKey: `${input.idempotencyKey}:${index}`,
          userId: input.userId,
          slotId: stop.slotId,
          quantity: stop.quantity,
          couponCode: index === couponIndex ? code : undefined,
        });
        held.push(booking);
      } catch (err) {
        const title = slotById.get(stop.slotId)!.experience.title;
        throw new PlanHoldError(`${title}: ${err instanceof Error ? err.message : "could not be held."}`);
      }
    }
  } catch (err) {
    await Promise.all(
      held
        .filter((b) => b.status === BookingStatus.HOLD_RESERVED)
        .map((b) => releaseHoldForUser(b.id, input.userId).catch(() => false))
    );
    throw err;
  }
  return held;
}
