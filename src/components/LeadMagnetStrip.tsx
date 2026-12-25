"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Mail, Sparkles } from "lucide-react";

interface LeadMagnetStripProps {
  defaultNeighborhood?: string;
  defaultMood?: string;
  compactTitle?: string;
}

export function LeadMagnetStrip({
  defaultNeighborhood = "Bandra West",
  defaultMood = "date-night",
  compactTitle = "Get This Weekend's Best Mumbai Plans + ₹200 Off (FREEZME200)",
}: LeadMagnetStripProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          preferredNeighborhood: defaultNeighborhood,
          primaryMood: defaultMood,
        }),
      });
      const data = (await res.json()) as { error?: string; emailed?: boolean };
      if (!res.ok) {
        setStatus({ ok: false, text: data.error || "Please enter your name and valid email." });
        return;
      }
      setName("");
      setEmail("");
      setStatus({
        ok: true,
        text: data.emailed
          ? "Sent! Check your inbox for coupon FREEZME200 (₹200 off bookings ₹999+) and this weekend's picks."
          : "You're on the list. Use code FREEZME200 at checkout for ₹200 off bookings ₹999+.",
      });
    } catch {
      setStatus({ ok: false, text: "Network error submitting request." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Free Mumbai Weekend Plan & Coupon"
      className="rounded-2xl border border-[#D94E28]/30 bg-[#FAF6F0] p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <p className="inline-flex items-center gap-1.5 font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            <Mail className="h-3.5 w-3.5" />
            Free Mumbai Dispatch · Instant ₹200 Coupon
          </p>
          <h2 className="font-serif-display text-2xl text-[#141312]">{compactTitle}</h2>
          <p className="text-xs text-[#5A544C]">
            We&apos;ll email code <strong className="font-mono-data text-[#141312]">FREEZME200</strong>{" "}
            (₹200 off orders ₹999+) and curated slots near {defaultNeighborhood}.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto"
        >
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            aria-label="Your name for ₹200 Freezme coupon"
            className="rounded-xl border border-[#E5DDD0] bg-white px-3 py-2.5 text-xs text-[#141312] sm:w-36"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@email.com"
            aria-label="Email for ₹200 Freezme coupon"
            className="rounded-xl border border-[#E5DDD0] bg-white px-3 py-2.5 text-xs text-[#141312] sm:w-52"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D94E28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B93D1B] transition disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Email Me ₹200 Off
          </button>
        </form>
      </div>

      {status && (
        <p
          className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
            status.ok ? "bg-[#E6F4EE] text-[#236B4E]" : "bg-[#D94E28]/10 text-[#B93D1B]"
          }`}
        >
          {status.text}
        </p>
      )}
    </section>
  );
}
