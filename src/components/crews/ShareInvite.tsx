"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

const JOIN_URL = "https://freezme.in/join";

/** "Ask a friend to join": the system share sheet where there is one, otherwise copy the link. */
export function ShareInvite({ className = "" }: { className?: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    setNote(null);
    const data = {
      title: "Freezme Crews",
      text: "Freezme Crews: six people, one Saturday in Mumbai. Free to join. Take the 2-minute quiz:",
      url: JOIN_URL,
    };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(JOIN_URL);
      setNote("Link copied. Paste it to a friend.");
    } catch {
      setNote(`Copy this link: ${JOIN_URL}`);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink underline decoration-border-archival decoration-2 underline-offset-[6px] transition hover:decoration-ink"
      >
        <Share2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        Ask a friend to join
      </button>
      <p role="status" className="mt-1 min-h-5 text-sm text-ink-muted">
        {note}
      </p>
    </div>
  );
}
