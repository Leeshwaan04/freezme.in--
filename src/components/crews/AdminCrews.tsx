"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CREW_AREAS, CREW_FORMATS, CREW_GENDERS, CREW_QUESTIONS, labelFor } from "@/lib/crews/quiz";
import { formatCrewTime, type CrewSeatPaymentStatusView, type CrewSeatStatusView, type CrewSlotView } from "@/lib/crews/types";

interface AdminSeatPerson {
  seatId: string;
  status: CrewSeatStatusView;
  holdExpiresAt: string | null;
  payment: { status: CrewSeatPaymentStatusView; amountInr: number } | null;
  email: string;
  firstName: string | null;
  gender: string | null;
  birthYear: number | null;
  phone: string | null;
}

interface AdminSlot extends CrewSlotView {
  isOpen: boolean;
  seats: number;
  people: AdminSeatPerson[];
}

interface AdminPerson {
  email: string;
  firstName: string;
  phone: string;
  birthYear: number;
  gender: string;
  areas: string[];
  formats: string[];
  answers: Record<string, string | string[]>;
  friendEmail: string | null;
  marketingOptIn: boolean;
  joinedAt: string;
}

interface AdminRefundRequest {
  paymentRowId: string;
  paymentId: string | null;
  amountInr: number;
  why: "cancelled" | "no_place" | "by_us";
  reason: string | null;
  requestedAt: string;
  paidAt: string | null;
  email: string;
  firstName: string | null;
  phone: string | null;
  slot: CrewSlotView;
}

interface AdminCrewsResponse {
  refundRequests: AdminRefundRequest[];
  slots: AdminSlot[];
  people: AdminPerson[];
}

const WHY_LABEL: Record<AdminRefundRequest["why"], string> = {
  cancelled: "Freed their seat 48+ hours before",
  no_place: "Paid after the Saturday filled up",
  by_us: "Refund by the team",
};

function rupees(amountInr: number): string {
  return `\u20b9${amountInr.toLocaleString("en-IN")}`;
}

/** "27 Dec, 4:05 pm" in Mumbai time. */
function shortTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

type Load =
  | { status: "loading" }
  | { status: "refused"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; data: AdminCrewsResponse };

const SEAT_STATUSES: CrewSeatStatusView[] = ["REQUESTED", "HELD", "CONFIRMED", "CANCELLED", "ATTENDED", "NO_SHOW"];

const PAYMENT_LABEL: Record<CrewSeatPaymentStatusView, string> = {
  PAID: "Paid",
  REFUND_REQUESTED: "Refund waiting for approval",
  REFUND_DECLINED: "Refund declined",
  REFUND_PENDING: "Refund on its way",
  REFUNDED: "Refunded",
  REFUND_FAILED: "Refund failed: refund by hand in Dodo",
};

/** "Paid ₹1,499", "Held, not paid", "Not paid". */
function paymentText(p: AdminSeatPerson): string {
  if (p.payment) return `${PAYMENT_LABEL[p.payment.status]} ${rupees(p.payment.amountInr)}`;
  if (p.status === "HELD") {
    return p.holdExpiresAt && new Date(p.holdExpiresAt).getTime() > Date.now() ? "Held, paying now" : "Not paid; hold ran out";
  }
  return "Not paid";
}

const cell = "border border-border-archival px-2 py-1.5 text-left align-top";

/** One CSV field: quoted, and with spreadsheet formulas defused. */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadPeopleCsv(people: AdminPerson[]) {
  const header = [
    "joinedAt",
    "firstName",
    "email",
    "phone",
    "birthYear",
    "gender",
    "areas",
    "formats",
    "friendEmail",
    "marketingOptIn",
    ...CREW_QUESTIONS.map((q) => `q_${q.id}`),
  ];
  const rows = people.map((p) => [
    p.joinedAt,
    p.firstName,
    p.email,
    p.phone,
    String(p.birthYear),
    p.gender,
    p.areas.join("|"),
    p.formats.join("|"),
    p.friendEmail ?? "",
    p.marketingOptIn ? "yes" : "no",
    ...CREW_QUESTIONS.map((q) => {
      const a = p.answers?.[q.id];
      return Array.isArray(a) ? a.join("|") : (a ?? "");
    }),
  ]);
  const csv = [header, ...rows].map((r) => r.map(csvField).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `freezme-crews-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function fetchAdminCrews(signal?: AbortSignal): Promise<Load | null> {
  try {
    const res = await fetch("/api/admin/crews", { cache: "no-store", signal });
    const json = (await res.json().catch(() => ({}))) as Partial<AdminCrewsResponse> & { error?: string };
    if (res.status === 401 || res.status === 403) {
      return { status: "refused", message: json.error || "Admin role required." };
    }
    if (!res.ok || !json.slots || !json.people) {
      return { status: "error", message: json.error || "Couldn't load crews." };
    }
    return { status: "ready", data: { refundRequests: json.refundRequests ?? [], slots: json.slots, people: json.people } };
  } catch {
    return signal?.aborted ? null : { status: "error", message: "Couldn't reach the server." };
  }
}

function Console() {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [refundAsk, setRefundAsk] = useState<string | null>(null);
  const [decisionAsk, setDecisionAsk] = useState<{ id: string; kind: "approve" | "decline" } | null>(null);

  const [date, setDate] = useState("");
  const [time, setTime] = useState("11:00");
  const [area, setArea] = useState(CREW_AREAS[0].id);
  const [format, setFormat] = useState(CREW_FORMATS[0].id);
  const [seats, setSeats] = useState(24);
  const [minAge, setMinAge] = useState("");
  const [note, setNote] = useState("");

  const reload = useCallback(async () => {
    const next = await fetchAdminCrews();
    if (next) setLoad(next);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchAdminCrews(controller.signal).then((next) => {
      if (next && !controller.signal.aborted) setLoad(next);
    });
    return () => controller.abort();
  }, []);

  async function act(key: string, body: Record<string, unknown>, okText: string) {
    setSaving(key);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/crews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "That change didn't save." });
        return false;
      }
      setFeedback({ ok: true, text: okText });
      await reload();
      return true;
    } catch {
      setFeedback({ ok: false, text: "Couldn't reach the server." });
      return false;
    } finally {
      setSaving(null);
    }
  }

  async function createSlot(e: FormEvent) {
    e.preventDefault();
    if (!date || !time) {
      setFeedback({ ok: false, text: "Pick a date and a time." });
      return;
    }
    const ok = await act(
      "create",
      {
        action: "CREATE_SLOT",
        startsAt: `${date}T${time}:00+05:30`,
        area,
        format,
        seats,
        ...(minAge ? { minAge: Number(minAge) } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
      "Saturday opened."
    );
    if (ok) {
      setNote("");
      setMinAge("");
    }
  }

  if (load.status === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Loading crews…
      </p>
    );
  }
  if (load.status === "refused") {
    return <p className="border border-border-archival bg-surface p-4 text-sm text-ink">{load.message} This page is for Freezme admins.</p>;
  }
  if (load.status === "error") {
    return (
      <div role="alert" className="border border-terracotta-strong/50 bg-surface p-4 text-sm text-ink">
        {load.message}{" "}
        <button type="button" className="font-semibold underline" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }

  const { refundRequests, slots, people } = load.data;
  const field = "block h-10 w-full border border-border-archival bg-surface px-2 text-sm text-ink";

  return (
    <div className="space-y-10">
      {feedback && (
        <p
          role="status"
          className={`border px-3 py-2 text-sm ${
            feedback.ok ? "border-sage/40 bg-sage-soft text-sage" : "border-terracotta-strong/40 bg-surface text-terracotta-strong"
          }`}
        >
          {feedback.text}
        </p>
      )}

      <section aria-labelledby="refunds-heading" className="border border-ink bg-surface p-4 sm:p-5">
        <h2 id="refunds-heading" className="text-lg font-semibold text-ink">
          Refunds to approve ({refundRequests.length})
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          No refund goes out until you approve it here. Approving sends the full amount back through Dodo and emails the
          person; declining keeps the money paid and emails them that it wasn&apos;t approved.
        </p>
        {refundRequests.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Nothing waiting.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {refundRequests.map((r) => {
              const asking = decisionAsk?.id === r.paymentRowId ? decisionAsk.kind : null;
              const busy = saving === `decide-${r.paymentRowId}`;
              return (
                <li key={r.paymentRowId} className="border border-border-archival p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 text-sm">
                      <p className="font-semibold text-ink">
                        {r.firstName ?? "\u2014"} &middot; {rupees(r.amountInr)} &middot; {WHY_LABEL[r.why]}
                      </p>
                      <p className="break-all text-ink-muted">
                        {r.email}
                        {r.phone ? ` \u00b7 ${r.phone}` : ""}
                      </p>
                      <p className="text-ink-muted">
                        {formatCrewTime(r.slot.startsAt)} &middot; {r.slot.formatLabel} &middot; {r.slot.areaLabel}
                      </p>
                      <p className="text-xs text-ink-muted">
                        Asked {shortTime(r.requestedAt)}
                        {r.paidAt ? ` \u00b7 paid ${shortTime(r.paidAt)}` : ""}
                        {r.paymentId ? (
                          <>
                            {" \u00b7 Dodo payment "}
                            <span className="font-mono-data break-all">{r.paymentId}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    {asking ? (
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm for ${r.firstName ?? r.email}`}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void act(
                              `decide-${r.paymentRowId}`,
                              { action: asking === "approve" ? "APPROVE_REFUND" : "DECLINE_REFUND", paymentRowId: r.paymentRowId },
                              asking === "approve" ? `Refund of ${rupees(r.amountInr)} approved and sent to Dodo.` : "Refund declined."
                            ).then(() => setDecisionAsk(null))
                          }
                          className={`inline-flex min-h-9 items-center gap-2 px-3 text-xs font-semibold disabled:opacity-60 ${
                            asking === "approve" ? "bg-ink text-canvas hover:bg-ink/85" : "border border-terracotta-strong text-terracotta-strong"
                          }`}
                        >
                          {busy && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />}
                          {asking === "approve" ? `Yes, refund ${rupees(r.amountInr)}` : "Yes, decline"}
                        </button>
                        <button type="button" onClick={() => setDecisionAsk(null)} className="min-h-9 px-1 text-xs underline">
                          Not now
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDecisionAsk({ id: r.paymentRowId, kind: "approve" })}
                          className="min-h-9 bg-ink px-3 text-xs font-semibold text-canvas hover:bg-ink/85"
                        >
                          Approve refund
                        </button>
                        <button
                          type="button"
                          onClick={() => setDecisionAsk({ id: r.paymentRowId, kind: "decline" })}
                          className="min-h-9 border border-ink px-3 text-xs font-semibold text-ink hover:bg-ink hover:text-canvas"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="open-heading" className="border border-border-archival bg-surface p-4 sm:p-5">
        <h2 id="open-heading" className="text-lg font-semibold text-ink">
          Open a Saturday
        </h2>
        <form onSubmit={createSlot} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-ink-muted">
            Date
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-semibold text-ink-muted">
            Time (Mumbai)
            <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-semibold text-ink-muted">
            Area
            <select value={area} onChange={(e) => setArea(e.target.value)} className={`${field} mt-1`}>
              {CREW_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-muted">
            Format
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${field} mt-1`}>
              {CREW_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-muted">
            Seats (people, not tables)
            <input
              type="number"
              min={4}
              max={120}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className={`${field} mt-1`}
            />
          </label>
          <label className="text-xs font-semibold text-ink-muted">
            Minimum age (optional)
            <input
              type="number"
              min={18}
              max={40}
              placeholder="18; rooftop defaults to 25"
              value={minAge}
              onChange={(e) => setMinAge(e.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <label className="text-xs font-semibold text-ink-muted sm:col-span-2">
            Note (optional, max 140)
            <input type="text" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1`} />
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={saving === "create"}
              className="inline-flex h-10 items-center gap-2 bg-ink px-4 text-sm font-semibold text-canvas hover:bg-ink/85 disabled:opacity-60"
            >
              {saving === "create" && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              Open this Saturday
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="slots-heading">
        <h2 id="slots-heading" className="text-lg font-semibold text-ink">
          Saturdays ({slots.length})
        </h2>
        {slots.length === 0 && <p className="mt-2 text-sm text-ink-muted">No Saturdays in the last week or ahead.</p>}
        <div className="mt-3 space-y-6">
          {slots.map((slot) => {
            const held = slot.seats - slot.seatsLeft;
            return (
              <article key={slot.id} className="border border-border-archival bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-ink">
                      {formatCrewTime(slot.startsAt)} · {slot.formatLabel} · {slot.areaLabel}
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                      <span className="font-mono-data">
                        {held}/{slot.seats}
                      </span>{" "}
                      holding · {slot.minAge}+ · {slot.isOpen ? "Open for sign-ups" : "Closed"}
                      {slot.note ? ` · ${slot.note}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving === `open-${slot.id}`}
                    onClick={() =>
                      void act(
                        `open-${slot.id}`,
                        { action: "SET_SLOT_OPEN", slotId: slot.id, isOpen: !slot.isOpen },
                        slot.isOpen ? "Sign-ups closed." : "Sign-ups reopened."
                      )
                    }
                    className="h-9 border border-ink px-3 text-xs font-semibold text-ink hover:bg-ink hover:text-canvas disabled:opacity-60"
                  >
                    {slot.isOpen ? "Close sign-ups" : "Reopen sign-ups"}
                  </button>
                </div>

                {slot.people.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-muted">Nobody yet.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-sm">
                      <thead className="bg-sand text-xs text-ink-muted">
                        <tr>
                          <th className={cell}>First name</th>
                          <th className={cell}>Email</th>
                          <th className={cell}>Phone</th>
                          <th className={cell}>Gender</th>
                          <th className={cell}>Born</th>
                          <th className={cell}>Payment</th>
                          <th className={cell}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {slot.people.map((p) => (
                          <tr key={p.seatId}>
                            <td className={cell}>{p.firstName ?? "—"}</td>
                            <td className={`${cell} break-all`}>{p.email}</td>
                            <td className={`${cell} font-mono-data`}>{p.phone ?? "—"}</td>
                            <td className={cell}>{p.gender ? labelFor(CREW_GENDERS, p.gender) : "—"}</td>
                            <td className={`${cell} font-mono-data`}>{p.birthYear ?? "—"}</td>
                            <td
                              className={`${cell} ${p.payment?.status === "REFUND_FAILED" ? "font-semibold text-terracotta-strong" : p.payment?.status === "PAID" ? "text-sage" : ""}`}
                            >
                              {paymentText(p)}
                              {(p.payment?.status === "PAID" || p.payment?.status === "REFUND_DECLINED") &&
                                (refundAsk === p.seatId ? (
                                  <span className="mt-1 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      disabled={saving === `refund-${p.seatId}`}
                                      onClick={() =>
                                        void act(
                                          `refund-${p.seatId}`,
                                          { action: "REFUND_SEAT", seatId: p.seatId },
                                          "Seat freed and a full refund sent to Dodo."
                                        ).then(() => setRefundAsk(null))
                                      }
                                      className="min-h-8 bg-ink px-2 text-xs font-semibold text-canvas disabled:opacity-60"
                                    >
                                      Yes, refund in full
                                    </button>
                                    <button type="button" onClick={() => setRefundAsk(null)} className="min-h-8 px-1 text-xs underline">
                                      Keep
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setRefundAsk(p.seatId)}
                                    className="mt-1 block min-h-8 text-xs font-semibold text-ink underline underline-offset-2"
                                  >
                                    Refund
                                  </button>
                                ))}
                            </td>
                            <td className={cell}>
                              <select
                                aria-label={`Seat status for ${p.firstName ?? p.email}`}
                                value={p.status}
                                disabled={saving === `seat-${p.seatId}`}
                                onChange={(e) =>
                                  void act(
                                    `seat-${p.seatId}`,
                                    { action: "SET_SEAT_STATUS", seatId: p.seatId, status: e.target.value },
                                    "Seat updated."
                                  )
                                }
                                className="h-8 border border-border-archival bg-surface px-1 text-xs"
                              >
                                {SEAT_STATUSES.map((s) => (
                                  // A hold only comes from someone paying, never from here
                                  <option key={s} value={s} disabled={s === "HELD"}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="people-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="people-heading" className="text-lg font-semibold text-ink">
            Everyone who joined ({people.length})
          </h2>
          <button
            type="button"
            onClick={() => downloadPeopleCsv(people)}
            disabled={people.length === 0}
            className="inline-flex h-9 items-center gap-2 border border-ink px-3 text-xs font-semibold text-ink hover:bg-ink hover:text-canvas disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download CSV
          </button>
        </div>
        {people.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Nobody has joined yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse bg-surface text-sm">
              <thead className="bg-sand text-xs text-ink-muted">
                <tr>
                  <th className={cell}>Joined</th>
                  <th className={cell}>First name</th>
                  <th className={cell}>Email</th>
                  <th className={cell}>Phone</th>
                  <th className={cell}>Born</th>
                  <th className={cell}>Gender</th>
                  <th className={cell}>Areas</th>
                  <th className={cell}>Plans</th>
                  <th className={cell}>Friend</th>
                  <th className={cell}>News</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.email}>
                    <td className={`${cell} font-mono-data text-xs`}>{p.joinedAt.slice(0, 10)}</td>
                    <td className={cell}>{p.firstName}</td>
                    <td className={`${cell} break-all`}>{p.email}</td>
                    <td className={`${cell} font-mono-data`}>{p.phone}</td>
                    <td className={`${cell} font-mono-data`}>{p.birthYear}</td>
                    <td className={cell}>{labelFor(CREW_GENDERS, p.gender)}</td>
                    <td className={cell}>{p.areas.map((a) => labelFor(CREW_AREAS, a)).join(", ")}</td>
                    <td className={cell}>{p.formats.map((f) => labelFor(CREW_FORMATS, f)).join(", ")}</td>
                    <td className={`${cell} break-all`}>{p.friendEmail ?? "—"}</td>
                    <td className={cell}>{p.marketingOptIn ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminCrews() {
  const { user, loading, openAuthModal } = useAuth();

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="space-y-2 border-b border-border-archival pb-6">
        <Link href="/admin" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Admin console
        </Link>
        <h1 className="font-serif-display text-4xl text-ink sm:text-5xl">Crews</h1>
        <p className="text-sm text-ink-muted">
          Open Saturdays, see who paid for a seat, set seat status after the day, and download everyone who joined. Paid seats confirm themselves. No refund goes out until an admin approves it here.
        </p>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Checking your account…
        </p>
      ) : !user ? (
        <div className="border border-border-archival bg-surface p-4 text-sm text-ink">
          Sign in with an admin account to manage crews.{" "}
          <button type="button" onClick={openAuthModal} className="font-semibold underline">
            Sign in
          </button>
        </div>
      ) : user.role !== "ADMIN" ? (
        <p className="border border-border-archival bg-surface p-4 text-sm text-ink">
          Signed in as <strong>{user.email}</strong>, which doesn&apos;t have admin access. This page is for Freezme admins.
        </p>
      ) : (
        <Console key={user.id} />
      )}
    </div>
  );
}
