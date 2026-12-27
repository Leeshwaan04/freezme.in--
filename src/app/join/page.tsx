import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinFlow, type JoinReturn } from "@/components/crews/JoinFlow";
import { JoinProgress } from "@/components/crews/JoinProgress";
import { CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";

export const metadata: Metadata = {
  title: "Take the 2-minute quiz",
  description:
    `Seven quick questions, then pick a Saturday. Freezme puts you in a group of six people you'll get along with in Mumbai. The quiz is free; a seat is ${CREW_SEAT_PRICE_LABEL}.`,
  alternates: { canonical: "/join" },
};

/** Shown until the quiz has loaded in the browser (it restores answers saved in this tab). */
function JoinLoading() {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 sm:px-6" aria-busy="true">
      <JoinProgress filled={1} kicker="Loading the quiz" section="The quiz" />
      <h1 className="pt-7 font-serif-display text-[2.35rem] leading-[1.04] text-ink sm:pt-10 sm:text-5xl">
        Take the 2-minute quiz
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
        Seven quick questions, then pick a Saturday. The quiz is free; a seat is {CREW_SEAT_PRICE_LABEL}.
      </p>
      <div className="mt-8 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[3.75rem] border border-border-archival bg-surface/70 motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ slot?: string | string[]; seat?: string | string[]; payment_id?: string | string[] }>;
}) {
  const { slot, seat, payment_id: paymentId } = await searchParams;
  const id = (v: string | string[] | undefined, max: number) =>
    typeof v === "string" && /^[A-Za-z0-9_-]+$/.test(v) && v.length <= max ? v : null;
  const initialSlotId = id(slot, 40);
  // Dodo's checkout sends the person back here with the seat and the payment to check
  const seatId = id(seat, 40);
  const returned: JoinReturn | null = seatId ? { seatId, paymentId: id(paymentId, 120) } : null;

  return (
    <Suspense fallback={<JoinLoading />}>
      <JoinFlow initialSlotId={initialSlotId} returned={returned} />
    </Suspense>
  );
}
