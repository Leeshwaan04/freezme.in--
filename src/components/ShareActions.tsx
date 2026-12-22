"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

interface ShareActionsProps {
  path: string;
  title: string;
  whatsappText: string;
}

export function ShareActions({ path, title, whatsappText }: ShareActionsProps) {
  const [copied, setCopied] = useState(false);

  const canonicalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${path}`
      : `https://freezme.in${path}`;

  const waHref = `https://wa.me/?text=${encodeURIComponent(`${whatsappText} ${canonicalUrl}`)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted browsers
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={`Share ${title}`}>
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#145238] transition"
      >
        <Share2 className="h-3.5 w-3.5" />
        Share on WhatsApp
      </a>

      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#141312] hover:border-[#141312] transition"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-[#1B6B4A]" />
            Copied Link!
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-[#D94E28]" />
            Copy Link
          </>
        )}
      </button>
    </div>
  );
}
