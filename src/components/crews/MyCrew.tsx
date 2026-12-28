"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, RotateCcw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { QuizButton } from "@/components/crews/QuizButton";
import { ShareInvite } from "@/components/crews/ShareInvite";
import { TableOfSix } from "@/components/crews/TableOfSix";
import { joinLabels, splitCrewTime } from "@/components/crews/format";
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { CREW_AREAS, CREW_FORMATS, labelFor } from "@/lib/crews/quiz";
import type { CrewCancelResponse, CrewCheckoutResponse, CrewErrorResponse, CrewMeResponse, CrewSeatView } from "@/lib/crews/types";

type StatusLook = { label: string; dot: string; text: string };

const WAITING: StatusLook = { label: "", dot: "bg-saffron", text: "text-ink" };
const MUTED: StatusLook = { label: "", dot: "bg-ink-muted/40", text: "text-ink-muted" };

/** What to say about a seat, including what happened to the money. */
function statusOf(seat: CrewSeatView, now: number): StatusLook {
  const paidLabel = `paid ${CREW_SEAT_PRICE_LABEL}`;
  switch (seat.status) {
    case "HELD": {
      const until = seat.holdExpiresAt ? new Date(seat.holdExpiresAt).getTime() : 0;
      return until > now
        ? { ...WAITING, label: "Not paid yet \u2014 we\u2019re holding it for you for a few minutes" }
        : { ...WAITING, label: "Not paid yet \u2014 the hold ran out, so the seat is free for others" };
    }
    case "REQUESTED":
      return { ...WAITING, label: "Not paid yet" };
    case "CONFIRMED":
      return { label: seat.payment?.status === "PAID" ? `Confirmed \u00b7 ${paidLabel}` : "Confirmed", dot: "bg-sage", text: "text-sage font-semibold" };
    case "CANCELLED":
      if (seat.payment?.status === "REFUNDED") return { ...MUTED, label: `Cancelled \u00b7 ${CREW_SEAT_PRICE_LABEL} refunded` };
      if (seat.payment?.status === "REFUND_PENDING") return { ...MUTED, label: `Cancelled \u00b7 refund of ${CREW_SEAT_PRICE_LABEL} on its way` };
      if (seat.payment?.status === "REFUND_FAILED") return { ...MUTED, label: "Cancelled \u00b7 we\u2019re sorting out your refund and will email you" };
      if (seat.payment?.status === "REFUND_REQUESTED") return { ...MUTED, label: `Cancelled \u00b7 refund of ${CREW_SEAT_PRICE_LABEL} waiting for our team to approve it` };
      if (seat.payment?.status === "REFUND_DECLINED") return { ...MUTED, label: "Cancelled \u00b7 refund not approved; we emailed you about it" };
      return { ...MUTED, label: "Cancelled" };
    case "ATTENDED":
      return { label: "You went", dot: "bg-ink", text: "text-ink" };
    default:
      return { label: "Missed", dot: "bg-ink-muted", text: "text-ink-muted" };
  }
}

const FREED: Record<CrewCancelResponse["refund"], string> = {
  requested: `Your seat is free for someone else. Your refund of ${CREW_SEAT_PRICE_LABEL} is with our team: once they approve it, it goes back to the account you paid from, and we\u2019ll email you.`,
  too_late: `Your seat is free for someone else. It was less than ${CREW_REFUND_CUTOFF_HOURS} hours before the Saturday, so it isn\u2019t refunded.`,
  none: "Your seat is free for someone else. Thanks for letting us know.",
};

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: CrewMeResponse; loadedAt: number };

function PageFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-6 sm:pt-16 lg:px-8">{children}</div>;
}

function LoadingView() {
  return (
    <PageFrame>
      <div aria-busy="true" aria-label="Loading your crew" className="space-y-6">
        <div className="h-14 w-72 max-w-full bg-sand motion-safe:animate-pulse" />
        <div className="h-5 w-96 max-w-full bg-sand/80 motion-safe:animate-pulse" />
        <div className="mt-12 h-36 border border-border-archival bg-surface/70 motion-safe:animate-pulse" />
      </div>
    </PageFrame>
  );
}

function SignedOutView({ onSignIn }: { onSignIn: () => void }) {
  return (
    <PageFrame>
      <div className="grid items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h1 className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">Your crew</h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-muted">
            Sign in with the email you used for the quiz to see your Saturdays, or to free your seat if you can&rsquo;t
            make it.
          </p>
          <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex h-12 items-center justify-center border border-ink bg-ink px-6 text-[15px] font-semibold text-canvas transition-colors hover:bg-ink/85"
            >
              Sign in
            </button>
            <Link
              href="/join"
              className="inline-flex items-center gap-2 text-[15px] font-semibold text-ink underline decoration-border-archival decoration-2 underline-offset-[6px] hover:decoration-ink"
            >
              New here? Take the 2-minute quiz
            </Link>
          </div>
        </div>
        <div className="hidden lg:col-span-5 lg:block">
          <TableOfSix filled={0} you className="mx-auto w-64" />
        </div>
      </div>
    </PageFrame>
  );
}

function SeatRow({
  seat,
  loadedAt,
  confirming,
  cancelling,
  error,
  paying,
  payError,
  onAsk,
  onKeep,
  onCancel,
  onPay,
}: {
  seat: CrewSeatView;
  loadedAt: number;
  confirming: boolean;
  cancelling: boolean;
  error: string | null;
  paying: boolean;
  payError: string | null;
  onAsk: () => void;
  onKeep: () => void;
  onCancel: () => void;
  onPay: () => void;
}) {
  const { day, time } = splitCrewTime(seat.slot.startsAt);
  const status = statusOf(seat, loadedAt);
  const upcoming = new Date(seat.slot.startsAt).getTime() > loadedAt;
  const unpaid = seat.status === "HELD" || seat.status === "REQUESTED";
  const canCancel = (unpaid || seat.status === "CONFIRMED") && upcoming;
  const paidSeat = seat.status === "CONFIRMED" && seat.payment?.status === "PAID";
  const refundable = new Date(seat.slot.startsAt).getTime() - loadedAt >= CREW_REFUND_CUTOFF_HOURS * 60 * 60 * 1000;

  return (
    <li className="border-b border-border-archival py-6">
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
        <p className="font-mono-data text-xs uppercase tracking-[0.12em] text-ink-muted sm:text-[13px]">
          <span className="text-ink">{day}</span>
          <span className="sm:hidden"> · </span>
          <span className="sr-only hidden sm:inline">, </span>
          <span className="sm:mt-1 sm:block">{time}</span>
        </p>
        <div>
          <p
            className={`font-serif-display text-3xl leading-tight ${
              seat.status === "CANCELLED" ? "text-ink-muted line-through decoration-1" : "text-ink"
            }`}
          >
            {seat.slot.formatLabel}
          </p>
          <p className="mt-1 text-[15px] text-ink-muted">{seat.slot.areaLabel}</p>
          <p className={`mt-3 flex items-start gap-2 text-[15px] ${status.text}`}>
            <span className={`mt-[0.45rem] h-2 w-2 shrink-0 rounded-full ${status.dot}`} aria-hidden="true" />
            {status.label}
          </p>

          {unpaid && upcoming && !confirming && (
            <div className="mt-4">
              <button
                type="button"
                onClick={onPay}
                disabled={paying}
                className="inline-flex h-11 items-center gap-2 bg-terracotta-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-hover disabled:opacity-60"
              >
                {paying ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                )}
                Pay {CREW_SEAT_PRICE_LABEL} to confirm
              </button>
              {payError && (
                <p role="alert" className="mt-3 text-sm font-medium text-terracotta-strong">
                  {payError}
                </p>
              )}
            </div>
          )}

          {canCancel && !confirming && (
            <button
              type="button"
              onClick={onAsk}
              className="mt-4 min-h-11 text-[15px] font-semibold text-ink underline decoration-border-archival decoration-2 underline-offset-[6px] transition hover:decoration-ink"
            >
              I can&rsquo;t make it
            </button>
          )}

          {canCancel && confirming && (
            <div className="mt-4 border border-ink bg-surface p-4" role="group" aria-label="Free your seat">
              <p className="text-[15px] leading-relaxed text-ink">
                Free your seat on {day} so someone else can have it?
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {!paidSeat
                  ? "You haven\u2019t paid for it, so there\u2019s nothing to refund."
                  : refundable
                    ? `It\u2019s at least ${CREW_REFUND_CUTOFF_HOURS} hours before the Saturday, so your ${CREW_SEAT_PRICE_LABEL} is refunded in full once our team approves it.`
                    : `It\u2019s less than ${CREW_REFUND_CUTOFF_HOURS} hours before the Saturday, so the seat can\u2019t be refunded.`}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={cancelling}
                  className="inline-flex h-11 items-center gap-2 bg-ink px-5 text-sm font-semibold text-canvas transition-colors hover:bg-ink/85 disabled:opacity-60"
                >
                  {cancelling && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
                  Yes, free my seat
                </button>
                <button
                  type="button"
                  onClick={onKeep}
                  disabled={cancelling}
                  className="inline-flex h-11 items-center px-3 text-sm font-semibold text-ink underline underline-offset-4"
                >
                  Keep my seat
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm font-medium text-terracotta-strong">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function CrewView({ firstNameFallback }: { firstNameFallback: string }) {
  const { refreshUser } = useAuth();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [confirming, setConfirming] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [payError, setPayError] = useState<{ seatId: string; message: string } | null>(null);

  const fetchMe = useCallback(
    async (signal?: AbortSignal): Promise<Load | null> => {
      try {
        const res = await fetch("/api/crews/me", { cache: "no-store", signal });
        if (res.status === 401) {
          // The session ended: refreshing clears the user, and the page switches to "Sign in".
          if (!(await refreshUser())) return null;
          return { status: "error" };
        }
        if (!res.ok) return { status: "error" };
        const data = (await res.json()) as CrewMeResponse;
        return { status: "ready", data, loadedAt: Date.now() };
      } catch {
        return signal?.aborted ? null : { status: "error" };
      }
    },
    [refreshUser]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchMe(controller.signal).then((next) => {
      if (next && !controller.signal.aborted) setLoad(next);
    });
    return () => controller.abort();
  }, [fetchMe]);

  async function cancelSeat(seatId: string) {
    setCancelling(seatId);
    setCancelError(null);
    try {
      const res = await fetch(`/api/crews/seats/${encodeURIComponent(seatId)}/cancel`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Partial<CrewCancelResponse> & { error?: string };
      if (!res.ok || !data.seats) {
        setCancelError(data.error || "Couldn\u2019t free your seat right now. Please try again.");
        return;
      }
      const seats = data.seats;
      setLoad((l) => (l.status === "ready" ? { ...l, data: { ...l.data, seats }, loadedAt: Date.now() } : l));
      setConfirming(null);
      setNotice(FREED[data.refund ?? "none"]);
    } catch {
      setCancelError("We couldn\u2019t reach Freezme. Check your connection and try again.");
    } finally {
      setCancelling(null);
    }
  }

  async function paySeat(seatId: string) {
    setPaying(seatId);
    setPayError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/crews/seats/${encodeURIComponent(seatId)}/checkout`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as CrewCheckoutResponse | CrewErrorResponse | null;
      if (res.ok && data && "checkoutUrl" in data) {
        // Dodo's checkout brings the person back to /join, which confirms the seat
        window.location.assign(data.checkoutUrl);
        return;
      }
      setPayError({
        seatId,
        message: data && "error" in data ? data.error : "We couldn\u2019t open the payment just now. Please try again.",
      });
    } catch {
      setPayError({ seatId, message: "We couldn\u2019t reach Freezme. Check your connection and try again." });
    }
    setPaying(null);
  }

  if (load.status === "loading") return <LoadingView />;
  if (load.status === "error") {
    return (
      <PageFrame>
        <h1 className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">Your crew</h1>
        <div role="alert" className="mt-8 max-w-lg border border-dashed border-ink-muted/40 bg-surface/70 p-6">
          <p className="text-[16px] text-ink">We couldn&rsquo;t load your crew right now.</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: "loading" });
              void fetchMe().then((next) => {
                if (next) setLoad(next);
              });
            }}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink underline underline-offset-4"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      </PageFrame>
    );
  }

  const { profile, seats } = load.data;

  if (!profile) {
    return (
      <PageFrame>
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">Hello, {firstNameFallback}.</h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-muted">
              You haven&rsquo;t taken the quiz yet. It takes two minutes; then we put you in a group of six for a
              Saturday in Mumbai.
            </p>
            <QuizButton size="lg" className="mt-8 w-full sm:w-auto" />
          </div>
          <div className="hidden lg:col-span-5 lg:block">
            <TableOfSix filled={1} youLabel className="mx-auto w-64" />
          </div>
        </div>
      </PageFrame>
    );
  }

  const areaLabels = profile.areas.map((a) => labelFor(CREW_AREAS, a));

  return (
    <PageFrame>
      <div className="flex items-end justify-between gap-6 border-b border-ink pb-8">
        <div>
          <p className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            Your crew
          </p>
          <h1 className="mt-3 font-serif-display text-5xl leading-none text-ink sm:text-6xl">Hello, {profile.firstName}.</h1>
        </div>
        <TableOfSix filled={1} compact className="hidden w-28 shrink-0 sm:block" />
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-10">
        <section aria-labelledby="saturdays-heading" className="lg:col-span-7">
          <h2 id="saturdays-heading" className="font-serif-display text-3xl text-ink">
            Your Saturdays
          </h2>
          <p role="status" className="mt-2 min-h-6 text-[15px] text-sage">
            {notice}
          </p>
          {seats.length > 0 ? (
            <ul className="mt-2 border-t border-border-archival">
              {seats.map((seat) => (
                <SeatRow
                  key={seat.id}
                  seat={seat}
                  loadedAt={load.loadedAt}
                  confirming={confirming === seat.id}
                  cancelling={cancelling === seat.id}
                  error={confirming === seat.id ? cancelError : null}
                  onAsk={() => {
                    setConfirming(seat.id);
                    setCancelError(null);
                    setNotice(null);
                  }}
                  onKeep={() => setConfirming(null)}
                  onCancel={() => void cancelSeat(seat.id)}
                  paying={paying === seat.id}
                  payError={payError?.seatId === seat.id ? payError.message : null}
                  onPay={() => void paySeat(seat.id)}
                />
              ))}
            </ul>
          ) : (
            <div className="mt-2 border border-ink bg-surface px-5 py-6">
              <p className="font-serif-display text-2xl leading-snug text-ink">
                You&rsquo;re on the list for the next Saturday in {joinLabels(areaLabels)}.
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                We&rsquo;ll message you on WhatsApp and email when a crew is ready. First names and the place arrive a day
                before.
              </p>
            </div>
          )}
        </section>

        <aside aria-labelledby="answers-heading" className="lg:col-span-5">
          <div className="border border-border-archival bg-sand/60 p-6 sm:p-7">
            <h2 id="answers-heading" className="font-serif-display text-3xl text-ink">
              Your answers
            </h2>
            <dl className="mt-5 divide-y divide-border-archival border-y border-border-archival text-[15px]">
              <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                <dt className="text-ink-muted">Areas</dt>
                <dd className="text-ink">{areaLabels.join(", ")}</dd>
              </div>
              <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                <dt className="text-ink-muted">Plans</dt>
                <dd className="text-ink">{profile.formats.map((f) => labelFor(CREW_FORMATS, f)).join(", ")}</dd>
              </div>
              <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                <dt className="text-ink-muted">WhatsApp</dt>
                <dd className="text-ink">
                  Phone ending <span className="font-mono-data">····{profile.phoneLast4}</span>
                </dd>
              </div>
              {profile.friendEmail && (
                <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                  <dt className="text-ink-muted">With</dt>
                  <dd className="break-all text-ink">{profile.friendEmail}</dd>
                </div>
              )}
            </dl>
            <Link
              href="/join"
              className="group mt-5 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink"
            >
              Retake the quiz
              <ArrowRight
                className="h-4 w-4 text-ink transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
          <ShareInvite className="mt-6" />
        </aside>
      </div>
    </PageFrame>
  );
}

export function MyCrew() {
  const { user, loading, openAuthModal } = useAuth();

  // Arriving from the end of the quiz (scrolled down), start at the top of the page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (loading) return <LoadingView />;
  if (!user) return <SignedOutView onSignIn={openAuthModal} />;
  // Keyed by the person, so signing in as someone else starts a fresh load.
  return <CrewView key={user.id} firstNameFallback={user.name.split(" ")[0] || "there"} />;
}
