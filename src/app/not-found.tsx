import Link from "next/link";

// Shown for unknown experiences, plans, guides and any unmatched URL. Kept as a Server
// Component with plain links: Next ships the root not-found file alongside every route.
export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-3xl flex-col justify-center px-4 py-16 sm:px-6">
      <p className="font-mono-data text-xs font-semibold uppercase tracking-[0.14em] text-[#D94E28]">
        404 · Page not found
      </p>
      <h1 className="font-serif-display mt-3 text-4xl leading-tight text-[#141312] sm:text-5xl">
        This plan didn&rsquo;t make it to Mumbai.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#5A544C]">
        The link may be old, or the listing is no longer on Freezme. Tell us what you&rsquo;re in the mood
        for and we&rsquo;ll build a plan with bookable slots.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/explore"
          className="inline-flex items-center bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B]"
        >
          Plan my evening
        </Link>
        <Link
          href="/itineraries"
          className="inline-flex items-center border border-[#141312] px-5 py-3 text-sm font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
        >
          Ready-made plans
        </Link>
        <Link
          href="/mumbai"
          className="inline-flex items-center border border-[#E5DDD0] px-5 py-3 text-sm font-semibold text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
        >
          Mumbai guides
        </Link>
      </div>
    </section>
  );
}
