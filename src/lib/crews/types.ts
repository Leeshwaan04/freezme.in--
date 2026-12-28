/** Browser-safe shapes returned by the /api/crews routes. */

export type CrewSeatStatusView = "REQUESTED" | "HELD" | "CONFIRMED" | "CANCELLED" | "ATTENDED" | "NO_SHOW";

export interface CrewSlotView {
  id: string;
  /** ISO time in UTC; show it in Mumbai time with formatCrewTime. */
  startsAt: string;
  area: string;
  areaLabel: string;
  format: string;
  formatLabel: string;
  note: string | null;
  seatsLeft: number;
  minAge: number;
}

export interface CrewSeatPaymentView {
  status: CrewSeatPaymentStatusView;
  amountInr: number;
}

/** REFUND_REQUESTED waits for an admin to approve it; REFUND_DECLINED means an admin said no. */
export type CrewSeatPaymentStatusView = "PAID" | "REFUND_REQUESTED" | "REFUND_DECLINED" | "REFUND_PENDING" | "REFUNDED" | "REFUND_FAILED";

export interface CrewSeatView {
  id: string;
  status: CrewSeatStatusView;
  /** While HELD: when the place goes back on sale if unpaid (ISO). In the past means the hold ran out. */
  holdExpiresAt: string | null;
  /** The payment that settled this seat, if any. */
  payment: CrewSeatPaymentView | null;
  slot: CrewSlotView;
}

export interface CrewProfileView {
  firstName: string;
  areas: string[];
  formats: string[];
  /** Last four digits only; the full number is never sent back to the browser. */
  phoneLast4: string;
  friendEmail: string | null;
}

export interface CrewSlotsResponse {
  slots: CrewSlotView[];
}

export interface CrewMeResponse {
  profile: CrewProfileView | null;
  seats: CrewSeatView[];
}

export interface CrewJoinResponse {
  ok: true;
  /** The seat picked (held until it's paid for), or null when joining the list for the next Saturday. */
  seat: CrewSeatView | null;
  /** Whether the "you're on the list" email went out. */
  emailSent: boolean;
}

export interface CrewCheckoutResponse {
  /** Where to send the browser to pay: Dodo's hosted checkout. */
  checkoutUrl: string;
}

/** not_placed: the payment arrived after the Saturday filled up; the refund waits for an admin to approve it. */
export type CrewPaymentOutcome = "confirmed" | "pending" | "failed" | "not_placed";

export interface CrewVerifyResponse {
  outcome: CrewPaymentOutcome;
  seat: CrewSeatView | null;
  firstName: string;
  areaLabels: string[];
  email: string;
  /** Whether the receipt email went out during this check. */
  emailSent: boolean;
}

export interface CrewCancelResponse {
  ok: true;
  seats: CrewSeatView[];
  /** What happened to the money: "requested" (refund waits for an admin to approve it), "too_late" or "none" (nothing was paid). */
  refund: "requested" | "too_late" | "none";
}

export interface CrewErrorResponse {
  error: string;
  /** Machine-readable reason, when the UI should react to it. */
  code?: "SLOT_FULL" | "SLOT_CLOSED" | "AGE_RULE" | "AUTH_REQUIRED" | "INVALID" | "ALREADY_PAID" | "PAYMENTS_UNAVAILABLE" | "NOT_FOUND";
}

/** "Sat 10 Jan, 11:00 am" in Mumbai time, whatever the viewer's time zone. */
export function formatCrewTime(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .toLowerCase();
  return `${day}, ${time}`;
}
