import type { BookingRecord } from "@/lib/client-types";

export type PayResult =
  | { ok: true; redirected: true }
  | { ok: true; redirected: false; booking: BookingRecord; earnedPoints: number }
  | { ok: false; error: string };

type GatewayMode = "dodo-live" | "e2e-test" | "unavailable";

async function getGatewayMode(): Promise<GatewayMode> {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) return "unavailable";
    const data = (await res.json()) as { paymentGateway?: GatewayMode };
    return data.paymentGateway ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

/** Starts payment for an existing unpaid hold: redirects to the hosted checkout, or confirms instantly when nothing is owed. */
export async function payForBooking(bookingId: string): Promise<PayResult> {
  const mode = await getGatewayMode();
  if (mode === "unavailable") {
    return { ok: false, error: "Online payments are temporarily unavailable. Please try again soon." };
  }

  try {
    if (mode === "dodo-live") {
      const res = await fetch("/api/payments/dodo/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "BOOKING", bookingId }),
      });
      const data = (await res.json()) as {
        checkoutUrl?: string;
        zeroPayConfirmed?: boolean;
        booking?: BookingRecord;
        earnedPoints?: number;
        error?: string;
      };
      if (!res.ok) return { ok: false, error: data.error || "Could not start payment." };
      if (data.zeroPayConfirmed && data.booking) {
        return { ok: true, redirected: false, booking: data.booking, earnedPoints: data.earnedPoints ?? 0 };
      }
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return { ok: true, redirected: true };
      }
      return { ok: false, error: "Payment page was not returned. Please try again." };
    }

    // e2e-test gateway (automated tests only)
    const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gateway: "E2E_TEST" }),
    });
    const data = (await res.json()) as { booking?: BookingRecord; earnedPoints?: number; error?: string };
    if (!res.ok || !data.booking) return { ok: false, error: data.error || "Payment failed." };
    return { ok: true, redirected: false, booking: data.booking, earnedPoints: data.earnedPoints ?? 0 };
  } catch {
    return { ok: false, error: "Network error. Please check your connection and try again." };
  }
}

export type PayManyResult =
  | { ok: true; redirected: true }
  | { ok: true; redirected: false; bookings: BookingRecord[]; earnedPoints: number }
  | { ok: false; error: string };

/** One payment for several held bookings (every stop of a plan). */
export async function payForBookings(bookingIds: string[]): Promise<PayManyResult> {
  const mode = await getGatewayMode();
  if (mode === "unavailable") {
    return { ok: false, error: "Online payments are temporarily unavailable. Please try again soon." };
  }

  try {
    if (mode === "dodo-live") {
      const res = await fetch("/api/payments/dodo/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "BOOKING_BUNDLE", bookingIds }),
      });
      const data = (await res.json()) as {
        checkoutUrl?: string;
        zeroPayConfirmed?: boolean;
        bookings?: BookingRecord[];
        error?: string;
      };
      if (!res.ok) return { ok: false, error: data.error || "Could not start payment." };
      if (data.zeroPayConfirmed && data.bookings) {
        return { ok: true, redirected: false, bookings: data.bookings, earnedPoints: 0 };
      }
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return { ok: true, redirected: true };
      }
      return { ok: false, error: "Payment page was not returned. Please try again." };
    }

    // e2e-test gateway (automated tests only): settle each hold
    const bookings: BookingRecord[] = [];
    let earnedPoints = 0;
    for (const bookingId of bookingIds) {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway: "E2E_TEST" }),
      });
      const data = (await res.json()) as { booking?: BookingRecord; earnedPoints?: number; error?: string };
      if (!res.ok || !data.booking) return { ok: false, error: data.error || "Payment failed." };
      bookings.push(data.booking);
      earnedPoints += data.earnedPoints ?? 0;
    }
    return { ok: true, redirected: false, bookings, earnedPoints };
  } catch {
    return { ok: false, error: "Network error. Please check your connection and try again." };
  }
}
