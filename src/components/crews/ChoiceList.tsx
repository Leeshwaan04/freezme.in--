"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";

export interface ChoiceItem {
  id: string;
  label: ReactNode;
  note?: ReactNode;
  /** Extra content on the right, before the marker (tags such as "25+"). */
  aside?: ReactNode;
}

/**
 * Big, thumb-sized answer buttons. "single" marks the pick with a round marker, "multi" with a
 * square one; both are real buttons with aria-pressed so they work with any input.
 */
export function ChoiceList({
  items,
  kind,
  selected,
  onToggle,
  max,
  labelledBy,
}: {
  items: readonly ChoiceItem[];
  kind: "single" | "multi";
  selected: readonly string[];
  onToggle: (id: string) => void;
  max?: number;
  labelledBy?: string;
}) {
  const atMax = kind === "multi" && max !== undefined && selected.length >= max;

  return (
    <ul role="group" aria-labelledby={labelledBy} className="space-y-3">
      {items.map((item) => {
        const isOn = selected.includes(item.id);
        const blocked = atMax && !isOn;
        return (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={isOn}
              disabled={blocked}
              onClick={() => onToggle(item.id)}
              className={`flex min-h-[3.75rem] w-full items-center gap-4 border px-5 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 ${
                isOn
                  ? `${kind === "single" ? "crew-pick" : ""} border-ink bg-surface shadow-[inset_0_0_0_1px_#141312]`
                  : "border-border-archival bg-surface/70 hover:border-ink"
              } disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-border-archival`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-medium leading-snug text-ink">{item.label}</span>
                {item.note && <span className="mt-0.5 block text-pretty text-sm leading-snug text-ink-muted">{item.note}</span>}
              </span>
              {item.aside}
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center border transition-colors ${
                  kind === "single" ? "rounded-full" : ""
                } ${isOn ? "border-terracotta-strong bg-terracotta-strong text-white" : "border-ink-muted/50 bg-canvas"}`}
              >
                {isOn && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
