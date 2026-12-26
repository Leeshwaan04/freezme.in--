/** Browser-safe shapes returned by the /api/crews routes. */

export type CrewSeatStatusView = "REQUESTED" | "CONFIRMED" | "CANCELLED" | "ATTENDED" | "NO_SHOW";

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

export interface CrewSeatView {
  id: string;
  status: CrewSeatStatusView;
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
  /** The seat asked for, or null when joining the list for the next Saturday in the person's areas. */
  seat: CrewSeatView | null;
  /** Whether the "you're on the list" email went out. */
  emailSent: boolean;
}

export interface CrewErrorResponse {
  error: string;
  /** Machine-readable reason, when the UI should react to it. */
  code?: "SLOT_FULL" | "SLOT_CLOSED" | "AGE_RULE" | "AUTH_REQUIRED" | "INVALID";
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
