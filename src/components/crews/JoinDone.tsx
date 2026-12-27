"use client";

import type { Ref } from "react";
import { QuizButton } from "@/components/crews/QuizButton";
import { ShareInvite } from "@/components/crews/ShareInvite";
import { TableOfSix } from "@/components/crews/TableOfSix";
import { joinLabels, splitCrewTime } from "@/components/crews/format";
import { CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import type { CrewSeatView } from "@/lib/crews/types";

export interface JoinDoneState {
  firstName: string;
  seat: CrewSeatView | null;
  emailSent: boolean;
  areaLabels: string[];
  email: string | null;
}

/** The last screen of /join: the seat confirmed (or a place on the list), and what happens next. */
export function JoinDone({ state, headingRef }: { state: JoinDoneState; headingRef: Ref<HTMLHeadingElement> }) {
  const when = state.seat ? splitCrewTime(state.seat.slot.startsAt) : null;
  const paid = state.seat?.status === "CONFIRMED";

  return (
    <div className="mx-auto max-w-2xl px-5 pb-20 pt-8 sm:px-6 sm:pt-12">
      <TableOfSix
        filled={6}
        stagger={{ startMs: 150, stepMs: 170 }}
        idle
        className="mx-auto w-52 sm:w-60"
      />

      <div className="crew-rise mt-8 text-center" style={{ animationDelay: "900ms" }}>
        <p className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
          Freezme Crews · Mumbai
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-3 font-serif-display text-5xl leading-[1.02] text-sage outline-none sm:text-6xl"
        >
          You&rsquo;re in, {state.firstName}.
        </h1>
      </div>

      <div className="crew-rise mt-10" style={{ animationDelay: "1050ms" }}>
        {state.seat && when ? (
          <div className="border border-ink bg-surface">
            <p className="border-b border-border-archival px-5 py-2.5 font-mono-data text-[11px] uppercase tracking-[0.16em] text-ink-muted">
              Your Saturday · {paid ? "Seat confirmed" : "Seat asked for"}
            </p>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-5 py-5">
              <div>
                <p className="font-serif-display text-3xl leading-tight text-ink">{state.seat.slot.formatLabel}</p>
                <p className="mt-1 text-[15px] text-ink-muted">{state.seat.slot.areaLabel}</p>
              </div>
              <p className="font-mono-data text-sm text-ink">
                {when.day} · {when.time}
              </p>
            </div>
            {paid && (
              <p className="border-t border-border-archival px-5 py-3 text-[15px] font-semibold text-sage">
                Paid {CREW_SEAT_PRICE_LABEL} · all taxes included
              </p>
            )}
          </div>
        ) : (
          <div className="border border-ink bg-surface px-5 py-5">
            <p className="font-serif-display text-2xl leading-snug text-ink">
              You&rsquo;re on the list for the next Saturday in {joinLabels(state.areaLabels)}.
            </p>
          </div>
        )}

        <h2 className="mt-12 font-serif-display text-3xl text-ink">What happens next</h2>
        <ol className="mt-4 border-t border-border-archival">
          {[
            ...(state.seat
              ? []
              : [`When a Saturday opens in your areas, we invite you. You pay for a seat (${CREW_SEAT_PRICE_LABEL}) when you pick it.`]),
            "We put crews of six together from everyone\u2019s answers, and a person checks every table.",
            "A day before, your crew\u2019s first names and the place arrive on WhatsApp and email.",
            "On the day, everyone pays the venue for their own order.",
          ].map((line, i) => (
            <li key={line} className="grid grid-cols-[2.25rem_1fr] text-pretty border-b border-border-archival py-4 text-[16px] leading-relaxed text-ink">
              <span className="font-mono-data text-sm text-ink-muted">0{i + 1}</span>
              {line}
            </li>
          ))}
        </ol>
        {state.emailSent && (
          <p className="mt-4 text-sm text-ink-muted">
            We&rsquo;ve emailed {state.email ? <strong className="font-semibold text-ink">{state.email}</strong> : "you"}{" "}
            {paid ? "your receipt" : "a copy of this"}.
          </p>
        )}

        <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <QuizButton href="/my-crew" label="See your crew page" size="lg" className="w-full sm:w-auto" />
          <ShareInvite />
        </div>
      </div>
    </div>
  );
}
