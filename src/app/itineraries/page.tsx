import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Clock, Compass, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { keepListedPlans, listedExperienceIds } from "@/lib/partners/listed";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

export const metadata: Metadata = {
  title: "Curated Mumbai Weekend Itineraries (2026) — Ready-Made Outing Plans",
  description:
    "Browse timed 2–3 stop Mumbai weekend itineraries for evenings out, group outings, and chill Sundays with exact per-person budgets and bookable venues.",
  alternates: {
    canonical: `${getSiteUrl()}/itineraries`,
  },
};

export default async function MumbaiItinerariesDirectoryPage() {
  const [curated, listedIds] = await Promise.all([
    prisma.itinerary.findMany({
      where: { slug: { not: null } },
      include: {
        stops: {
          include: { experience: true },
          orderBy: { stepOrder: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
    listedExperienceIds(),
  ]);
  const itineraries = keepListedPlans(curated, listedIds);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      <header className="rounded-3xl border border-[#E5DDD0] bg-white p-6 sm:p-10 shadow-sm space-y-4">
        <span className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
          USP 4 · Complete Weekend Plans, Not Scattered Listings
        </span>
        <h1 className="font-serif-display text-3xl sm:text-5xl text-[#141312] leading-tight">
          Ready-to-Book Mumbai Weekend Itineraries
        </h1>
        <p className="text-base text-[#5A544C] max-w-3xl">
          One search, one timed route, multiple Mumbai experiences. Open any curated plan to inspect
          each stop, see bookable slots, or customize it in the planner.
        </p>
        <Link
          href="/explore"
          className="inline-flex items-center gap-2 rounded-xl bg-[#141312] px-5 py-3 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
        >
          <Compass className="h-4 w-4" />
          Build your own plan
        </Link>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {itineraries.map((plan) => {
          const leadImg = plan.stops[0]?.experience.imageUrl || "/images/experiences/rooftop-evening.png";
          return (
            <article
              key={plan.id}
              className="group rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden shadow-sm hover:border-[#D94E28] transition flex flex-col justify-between"
            >
              <div>
                <Link href={`/itineraries/${plan.slug}`} className="block relative h-48 bg-[#1A2130]">
                  <Image
                    src={leadImg}
                    alt={plan.title}
                    fill
                    className="object-cover group-hover:scale-[1.02] transition"
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-[#141312]/90 px-2.5 py-0.5 font-mono-data text-[10px] uppercase text-white">
                    {plan.stops.length} Timed Stops
                  </span>
                </Link>
                <div className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#5A544C]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#1B6B4A]">
                      <Users className="h-3.5 w-3.5" />
                      {plan.partySize} people
                    </span>
                    <span className="font-mono-data font-bold text-[#141312]">
                      Est. ₹{plan.estimatedTotalInr.toLocaleString("en-IN")} total
                    </span>
                  </div>
                  <Link href={`/itineraries/${plan.slug}`}>
                    <h2 className="font-serif-display text-2xl text-[#141312] group-hover:text-[#D94E28] transition leading-snug">
                      {plan.title}
                    </h2>
                  </Link>
                  <p className="text-xs text-[#5A544C] line-clamp-2">{plan.summary}</p>
                  <ul className="space-y-1 pt-1 text-[11px] text-[#3A352F]">
                    {plan.stops.map((s) => (
                      <li key={s.id} className="inline-flex items-center gap-1.5 mr-3">
                        <Clock className="h-3 w-3 text-[#D94E28]" />
                        <strong>{s.timeLabel}</strong> · {s.experience.neighborhood}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="px-5 pb-5">
                <Link
                  href={`/itineraries/${plan.slug}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FAF6F0] border border-[#E5DDD0] px-4 py-2.5 text-xs font-semibold text-[#141312] group-hover:bg-[#141312] group-hover:text-white transition"
                >
                  Open Complete Itinerary
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <LeadMagnetStrip />
    </div>
  );
}
