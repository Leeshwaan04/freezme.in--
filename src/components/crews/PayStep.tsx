"use client";

import { useEffect, useState } from "react";
import { CircleAlert, Lock } from "lucide-react";
import { splitCrewTime } from "@/components/crews/format";
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import type { CrewSeatView } from "@/lib/crews/types";

/** Seconds left on a hold, counting down once a second. */
function useSecondsLeft(iso: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!iso) return 0;
  return Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
}

/** Step 13 of /join: what the seat is, what it costs, how long it's held, and what happens on paying. */
export function PayStep({ seat, notice }: { seat: CrewSeatView; notice: string | null }) {
  const left = useSecondsLeft(seat.holdExpiresAt);
  const { day, time } = splitCrewTime(seat.slot.startsAt);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  return (
    <div>
      {notice && (
        <p role="alert" className="mb-6 flex items-start gap-2 border border-terracotta-strong/50 bg-surface px-4 py-4 text-[15px] text-ink">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
          {notice}
        </p>
      )}

      <div className="border border-ink bg-surface">
        <p className="border-b border-border-archival px-5 py-2.5 font-mono-data text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          Your Saturday
        </p>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-5 py-5">
          <div>
            <p className="font-serif-display text-3xl leading-tight text-ink">{seat.slot.formatLabel}</p>
            <p className="mt-1 text-[15px] text-ink-muted">{seat.slot.areaLabel}</p>
          </div>
          <p className="font-mono-data text-sm text-ink">
            {day} · {time}
          </p>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-border-archival px-5 py-4">
          <p className="text-[15px] text-ink">One seat, all taxes included</p>
          <p className="font-serif-display text-3xl leading-none text-ink">{CREW_SEAT_PRICE_LABEL}</p>
        </div>
      </div>

      <p className="mt-5 text-[15px] leading-relaxed text-ink">
        {left > 0 ? (
          <>
            We&rsquo;re holding this seat for you for <span className="font-mono-data font-semibold">{clock}</span>.
          </>
        ) : (
          <>Your hold ran out. Pay now and we&rsquo;ll hold the seat again if a place is left.</>
        )}
      </p>

      <ul className="mt-6 space-y-2.5 border-t border-border-archival pt-5 text-[15px] leading-relaxed text-ink-muted">
        <li className="flex items-start gap-2.5">
          <Lock className="mt-1 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
          You pay on Dodo Payments&rsquo; secure checkout, then come straight back here.
        </li>
        <li className="pl-[1.625rem]">Your seat is confirmed as soon as the payment goes through.</li>
        <li className="pl-[1.625rem]">
          Can&rsquo;t make it? Free your seat at least {CREW_REFUND_CUTOFF_HOURS} hours before the Saturday and the{" "}
          {CREW_SEAT_PRICE_LABEL} is refunded in full once our team approves it.
        </li>
      </ul>
    </div>
  );
}
