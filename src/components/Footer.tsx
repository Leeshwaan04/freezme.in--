import Link from "next/link";
import { getLegalDetails } from "@/lib/legal";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#E5DDD0] bg-[#F3ECE1]/65">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="font-serif-display text-3xl text-[#141312]">FREEZME</span>
              <span className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
                Mumbai
              </span>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#5A544C]">
              Your life. More experiences. Discover Mumbai dining, comedy, adventure and weekend plans in
              one place, plan with friends, and earn Passport rewards on every booking.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-2">
            <h3 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">Explore</h3>
            <ul className="space-y-1.5 text-sm font-medium text-[#141312]">
              <li>
                <Link href="/" className="transition hover:text-[#D94E28]">
                  Plan with AI Concierge
                </Link>
              </li>
              <li>
                <Link href="/itineraries" className="transition hover:text-[#D94E28]">
                  Weekend Itineraries
                </Link>
              </li>
              <li>
                <Link href="/plans" className="transition hover:text-[#D94E28]">
                  Group Plans &amp; Open Tables
                </Link>
              </li>
              <li>
                <Link href="/passport" className="transition hover:text-[#D94E28]">
                  Freezme Passport
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="transition hover:text-[#D94E28]">
                  My Bookings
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
                <Link href="/mumbai/date-night" className="transition hover:text-[#D94E28]">
                  Date Night in Mumbai
                </Link>
              </li>
              <li>
                <Link href="/mumbai/fun-with-friends" className="transition hover:text-[#D94E28]">
                  Fun With Friends
                </Link>
              </li>
              <li>
                <Link href="/mumbai/bandra-west" className="transition hover:text-[#D94E28]">
                  Bandra West Experiences
                </Link>
              </li>
              <li>
                <Link href="/mumbai/this-weekend" className="transition hover:text-[#D94E28]">
                  This Weekend in Mumbai
                </Link>
              </li>
              <li>
                <Link href="/mumbai" className="font-semibold text-[#D94E28] transition hover:text-[#B93D1B]">
                  All Mumbai guides →
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-2">
            <h3 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">
              For venues
            </h3>
            <ul className="space-y-1.5 text-sm font-medium text-[#141312]">
              <li>
                <Link href="/business" className="transition hover:text-[#D94E28]">
                  List your venue
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-[#E5DDD0] pt-6 text-xs text-[#5A544C] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Freezme. Made in Mumbai.</p>
          <nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Link href="/terms" className="transition hover:text-[#D94E28]">
              Terms
            </Link>
            <Link href="/privacy" className="transition hover:text-[#D94E28]">
              Privacy
            </Link>
            <Link href="/refund-policy" className="transition hover:text-[#D94E28]">
              Cancellation &amp; refunds
            </Link>
            <a href={`mailto:${getLegalDetails().supportEmail}`} className="transition hover:text-[#D94E28]">
              Contact
            </a>
          </nav>
        </div>
        <p className="mt-3 text-xs text-[#5A544C]">
          All bookings are final sale — please check date, time and party size before paying.
        </p>
      </div>
    </footer>
  );
}
