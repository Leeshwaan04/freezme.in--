"use client";

import { CircleAlert, RotateCcw } from "lucide-react";
import { ChoiceList, type ChoiceItem } from "@/components/crews/ChoiceList";
import { joinLabels, splitCrewTime } from "@/components/crews/format";
import { CREW_AREAS, labelFor } from "@/lib/crews/quiz";
import type { CrewSlotView } from "@/lib/crews/types";

export type SlotsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; slots: CrewSlotView[] };

/** The value the "next Saturday in my areas" option stands for in the choice list. */
const ANY = "__any__";

function slotItem(slot: CrewSlotView): ChoiceItem {
  const { day, time } = splitCrewTime(slot.startsAt);
  return {
    id: slot.id,
    label: (
      <>
        <span className="font-serif-display text-[1.6rem] leading-none">{day}</span>
        <span className="sr-only">, </span>
        <span className="ml-2 font-mono-data text-sm text-ink-muted">{time}</span>
      </>
    ),
    note: (
      <>
        <span className="whitespace-nowrap">{slot.formatLabel}</span> ·{" "}
        <span className="whitespace-nowrap">{slot.areaLabel}</span>
        {(slot.minAge > 18 || slot.seatsLeft < 10) && (
          <span className="mt-1.5 flex flex-wrap gap-2">
            {slot.minAge > 18 && (
              <span className="border border-border-archival px-1.5 py-0.5 font-mono-data text-[11px] text-ink">
                <span className="sr-only">. </span>
                {slot.minAge}+ only
              </span>
            )}
            {slot.seatsLeft < 10 && (
              <span className="font-mono-data text-[12px] font-semibold text-ink">
                <span className="sr-only">. </span>
                {slot.seatsLeft} {slot.seatsLeft === 1 ? "seat" : "seats"} left
              </span>
            )}
          </span>
        )}
      </>
    ),
  };
}

function GroupLabel({ children }: { children: string }) {
  return (
    <p className="mb-3 font-mono-data text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">{children}</p>
  );
}

export function SlotStep({
  state,
  areas,
  slotId,
  slotChosen,
  notice,
  onPick,
  onRetry,
  labelledBy,
}: {
  state: SlotsState;
  areas: string[];
  slotId: string | null;
  slotChosen: boolean;
  notice: string | null;
  onPick: (slotId: string | null) => void;
  onRetry: () => void;
  labelledBy: string;
}) {
  const areaText = joinLabels(areas.map((a) => labelFor(CREW_AREAS, a))) || "your areas";
  const slots = state.status === "ready" ? state.slots : [];
  const mine = slots.filter((s) => areas.includes(s.area));
  const others = slots.filter((s) => !areas.includes(s.area));
  const pickedMissing = state.status === "ready" && slotChosen && slotId !== null && !slots.some((s) => s.id === slotId);
  const selected = slotChosen ? [slotId ?? ANY] : [];

  const anyItem: ChoiceItem = {
    id: ANY,
    label: "Any Saturday",
    note: `Invite me to the next one in ${areaText}.`,
  };
  const pick = (id: string) => onPick(id === ANY ? null : id);

  return (
    <div className="space-y-8">
      {notice && (
        <p role="alert" className="flex items-start gap-2 border border-terracotta-strong/50 bg-surface px-4 py-3 text-[15px] text-ink">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
          {notice}
        </p>
      )}
      {pickedMissing && !notice && (
        <p className="border border-border-archival bg-surface px-4 py-3 text-[15px] text-ink">
          The Saturday you picked is no longer open. Choose another below.
        </p>
      )}

      {state.status === "loading" && (
        <div aria-busy="true" aria-label="Loading Saturdays" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[5.25rem] border border-border-archival bg-surface/70 motion-safe:animate-pulse" />
          ))}
        </div>
      )}

      {state.status === "error" && (
        <div className="border border-dashed border-ink-muted/40 bg-surface/70 px-5 py-5">
          <p className="text-[15px] text-ink">We couldn&rsquo;t load the Saturdays just now.</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink underline underline-offset-4"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {state.status === "ready" && slots.length === 0 && (
        <p className="text-[16px] leading-relaxed text-ink-muted">
          No Saturdays are open for sign-ups right now. Join the list and we&rsquo;ll invite you to the next one in{" "}
          {areaText}.
        </p>
      )}

      {mine.length > 0 && (
        <div>
          <GroupLabel>In your areas</GroupLabel>
          <ChoiceList items={mine.map(slotItem)} kind="single" selected={selected} onToggle={pick} labelledBy={labelledBy} />
        </div>
      )}

      {others.length > 0 && (
        <div>
          <GroupLabel>{mine.length > 0 ? "In other areas" : "In other areas \u2014 none in yours yet"}</GroupLabel>
          <ChoiceList items={others.map(slotItem)} kind="single" selected={selected} onToggle={pick} labelledBy={labelledBy} />
        </div>
      )}

      <div>
        {slots.length > 0 && <GroupLabel>Or</GroupLabel>}
        <ChoiceList items={[anyItem]} kind="single" selected={selected} onToggle={pick} labelledBy={labelledBy} />
      </div>
    </div>
  );
}
