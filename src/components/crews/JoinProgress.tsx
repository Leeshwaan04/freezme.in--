import type { ReactNode } from "react";
import { TableOfSix } from "@/components/crews/TableOfSix";

/**
 * The /join progress band: the table filling up seat by seat, the step count and the section.
 * It sticks to the top of the screen so the table stays in view while a long question scrolls.
 */
export function JoinProgress({ filled, kicker, section }: { filled: number; kicker: ReactNode; section: ReactNode }) {
  return (
    // The band is as wide as the quiz column; the shadows carry its paper and hairline out to the
    // edges of the screen, like the header above it.
    <div className="sticky top-0 z-20 bg-canvas py-2 shadow-[0_0_0_100vmax_#faf7f2] [clip-path:inset(0_-100vmax)] after:pointer-events-none after:absolute after:inset-x-[-100vmax] after:bottom-0 after:h-px after:bg-border-archival sm:py-3">
      <div className="flex items-center gap-4 sm:gap-6">
        <TableOfSix filled={filled} compact className="h-[5.5rem] w-[5.5rem] shrink-0 sm:h-28 sm:w-28" />
        <div className="min-w-0">
          <p className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">{kicker}</p>
          <p className="mt-1 font-serif-display text-2xl italic leading-tight text-ink sm:text-[1.75rem]">{section}</p>
        </div>
      </div>
    </div>
  );
}
