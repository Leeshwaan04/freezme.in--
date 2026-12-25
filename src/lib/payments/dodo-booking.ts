import { PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  DodoApiError,
  DodoPricingError,
  createDodoBookingProduct,
  createDodoCheckoutSession,
  getDodoProduct,
  type DodoCheckoutSessionResult,
} from "@/lib/payments/dodo";

/** A customer-facing problem we can explain, as opposed to an outage. */
export class CheckoutUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutUnavailableError";
  }
}

const UNAVAILABLE = "Online payments are temporarily unavailable. Please try again in a few minutes.";

/** "The Habitat Saturday Comedy Showcase · Sat 8 PM Showcase · 2 seats", at most 100 characters (Dodo's limit). */
export function bookingLineItemName(input: { title: string; slotLabel?: string | null; quantity: number }): string {
  const seats = `${input.quantity} ${input.quantity === 1 ? "seat" : "seats"}`;
  const slot = input.slotLabel?.trim() ? input.slotLabel.trim().slice(0, 40) : "";
  const suffix = [slot, seats].filter(Boolean).map((p) => ` · ${p}`).join("");
  const room = 100 - suffix.length;
  const title = input.title.length > room ? `${input.title.slice(0, room - 1).trimEnd()}…` : input.title;
  return `${title}${suffix}`;
}

type PendingPayload = { dodoProductId?: string; amountPaise?: number };

/** Most stops one plan checkout can carry (Dodo metadata values stay short). */
export const MAX_BOOKINGS_PER_CHECKOUT = 4;

/**
 * Starts the Dodo hosted checkout for an unpaid hold. The cart holds one line, named after the
 * booking, priced at exactly the total Freezme showed, with GST included rather than added on top.
 */
export async function startDodoBookingCheckout(params: {
  bookingId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  returnUrl: string;
}): Promise<DodoCheckoutSessionResult> {
  const { bookingId, ...rest } = params;
  return startDodoBookingsCheckout({ ...rest, bookingIds: [bookingId] });
}

/**
 * One Dodo payment for one or more unpaid holds (a whole plan). Each booking is its own cart line,
 * priced at exactly the total Freezme showed for it, GST included, so the payment total is the sum
 * the customer saw.
 */
export async function startDodoBookingsCheckout(params: {
  bookingIds: string[];
  userId: string;
  customerName: string;
  customerEmail: string;
  returnUrl: string;
}): Promise<DodoCheckoutSessionResult> {
  const ids = [...new Set(params.bookingIds)];
  if (ids.length === 0 || ids.length > MAX_BOOKINGS_PER_CHECKOUT) {
    throw new CheckoutUnavailableError(`A checkout can include 1 to ${MAX_BOOKINGS_PER_CHECKOUT} bookings.`);
  }
  const found = await prisma.booking.findMany({
    where: { id: { in: ids }, userId: params.userId },
    include: { experience: true, slot: true, payments: { orderBy: { createdAt: "desc" } } },
  });
  if (found.length !== ids.length) throw new CheckoutUnavailableError("Some of these bookings could not be found.");
  // Keep the customer's order (the plan's running order) on the receipt
  const bookings = ids.map((id) => found.find((b) => b.id === id)!);
  const codes = bookings.map((b) => b.freezmeBookingCode).join(", ");

  try {
    const lines: Array<{ booking: (typeof bookings)[number]; productId: string; amountPaise: number }> = [];
    let template: Awaited<ReturnType<typeof getDodoProduct>> | undefined;

    for (const booking of bookings) {
      const amountPaise = booking.totalPaidInr * 100;
      const pending = booking.payments.find((p) => p.status === PaymentStatus.PENDING);
      const pendingPayload = (pending?.rawPayload ?? {}) as PendingPayload;
      // Reuse this booking's product if checkout is opened again for the same amount
      let productId =
        pendingPayload.dodoProductId && pendingPayload.amountPaise === amountPaise ? pendingPayload.dodoProductId : undefined;

      if (!productId) {
        template ??= await getDodoProduct(process.env.DODO_PRODUCT_BOOKING_UNIT!.trim());
        const product = await createDodoBookingProduct({
          name: bookingLineItemName({
            title: booking.experience.title,
            slotLabel: booking.slot?.slotLabel,
            quantity: booking.quantity,
          }),
          description: `Freezme booking ${booking.freezmeBookingCode} for ${booking.quantity} ${
            booking.quantity === 1 ? "guest" : "guests"
          }. Price includes GST and all fees. All bookings are final sale. Show your booking code at check-in.`,
          amountPaise,
          template,
          metadata: { bookingId: booking.id, freezmeBookingCode: booking.freezmeBookingCode },
        });
        productId = product.product_id;
      }
      lines.push({ booking, productId, amountPaise });
    }

    const single = bookings.length === 1;
    const session = await createDodoCheckoutSession({
      items: lines.map((line) => ({ productId: line.productId, quantity: 1 })),
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      returnUrl: params.returnUrl,
      metadata: single
        ? {
            type: "BOOKING",
            bookingId: bookings[0].id,
            userId: params.userId,
            freezmeBookingCode: bookings[0].freezmeBookingCode,
            experienceTitle: bookings[0].experience.title.slice(0, 80),
          }
        : {
            type: "BOOKING_BUNDLE",
            bookingIds: ids.join(","),
            userId: params.userId,
            freezmeBookingCodes: codes,
          },
    });

    for (const line of lines) {
      const pending = line.booking.payments.find((p) => p.status === PaymentStatus.PENDING);
      if (!pending) continue;
      await prisma.paymentTransaction.update({
        where: { id: pending.id },
        data: {
          gateway: "DODO_LIVE",
          gatewayOrderId: session.sessionId,
          rawPayload: {
            ...(pending.rawPayload as Record<string, unknown>),
            dodoProductId: line.productId,
            amountPaise: line.amountPaise,
            ...(single ? {} : { bundleBookingIds: ids }),
          },
        },
      });
    }
    return session;
  } catch (err) {
    if (err instanceof CheckoutUnavailableError) throw err;
    if (err instanceof DodoPricingError) {
      console.error(`[payments] Refusing checkout for ${codes}:`, err.message);
      throw new CheckoutUnavailableError(UNAVAILABLE);
    }
    if (err instanceof DodoApiError && err.status >= 400 && err.status < 500 && /minimum|too low|at least/i.test(err.body)) {
      throw new CheckoutUnavailableError(
        "This total is below the smallest amount we can take online. Try removing the coupon or Passport points."
      );
    }
    console.error(`[payments] Dodo checkout failed for ${codes}:`, err);
    throw new CheckoutUnavailableError(UNAVAILABLE);
  }
}
