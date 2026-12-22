import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#E5DDD0] bg-[#F3ECE1]/65">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="font-serif-display text-3xl text-[#141312]">FREEZME</span>
              <span className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
                Mumbai Edition
              </span>
            </div>
            <p className="text-sm leading-relaxed text-[#5A544C] max-w-md">
              Your life. More experiences. An intent-first Experience OS unifying curated Mumbai
              dining, comedy, cinema, adventure, group consensus, and cross-category Passport
              rewards.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-2">
            <h3 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">
              Consumer OS
            </h3>
            <ul className="space-y-1.5 text-sm font-medium text-[#141312]">
              <li>
                <Link href="/" className="hover:text-[#D94E28] transition">
                  AI Concierge &amp; Discovery
                </Link>
              </li>
              <li>
                <Link href="/plans" className="hover:text-[#D94E28] transition">
                  Social Group Plans
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="hover:text-[#D94E28] transition">
                  Booking Orchestration
                </Link>
              </li>
              <li>
                <Link href="/passport" className="hover:text-[#D94E28] transition">
                  Freezme Passport &amp; Graph
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-2">
            <h3 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">
              Mumbai Guides
            </h3>
            <ul className="space-y-1.5 text-sm font-medium text-[#141312]">
              <li>
                <Link href="/mumbai/date-night" className="hover:text-[#D94E28] transition">
                  Date Night in Mumbai
                </Link>
              </li>
              <li>
                <Link href="/mumbai/fun-with-friends" className="hover:text-[#D94E28] transition">
                  Fun With Friends
                </Link>
              </li>
              <li>
                <Link href="/mumbai/solo-meetups" className="hover:text-[#D94E28] transition">
                  Solo &amp; Open Social Tables
                </Link>
              </li>
              <li>
                <Link href="/mumbai/bandra-west" className="hover:text-[#D94E28] transition">
                  Bandra West Experiences
                </Link>
              </li>
              <li>
                <Link href="/mumbai/under-2000" className="hover:text-[#D94E28] transition">
                  Mumbai Under ₹2,000
                </Link>
              </li>
              <li>
                <Link href="/mumbai/this-weekend" className="hover:text-[#D94E28] transition">
                  This Weekend in Mumbai
                </Link>
              </li>
              <li>
                <Link href="/mumbai" className="hover:text-[#D94E28] transition font-semibold text-[#D94E28]">
                  All 30 Mumbai Guides →
                </Link>
              </li>
              <li>
                <Link href="/itineraries" className="hover:text-[#D94E28] transition">
                  Complete Weekend Itineraries
                </Link>
              </li>
              <li>
                <Link href="/compare-fees" className="hover:text-[#D94E28] transition">
                  Live Fee Comparison Index
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-2">
            <h3 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">
              Platform &amp; Connect
            </h3>
            <ul className="space-y-1.5 text-sm font-medium text-[#141312]">
              <li>
                <Link href="/business" className="hover:text-[#D94E28] transition">
                  Freezme Business (Merchant Portal)
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-[#D94E28] transition">
                  Freezme Admin &amp; Connect Console
                </Link>
              </li>
              <li>
                <Link href="/architecture" className="hover:text-[#D94E28] transition">
                  Engineering Blueprint &amp; 3-Tier Data
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E5DDD0] pt-6 text-xs text-[#5A544C]">
          <p>
            Vision A Architecture • Canonical 3-Tier Separation (Catalog · Live Inventory ·
            Immutable Ledger)
          </p>
          <p className="font-mono-data">
            Sandbox adapters simulate BookMyShow, District &amp; Direct Merchant feeds.
          </p>
        </div>
      </div>
    </footer>
  );
}
