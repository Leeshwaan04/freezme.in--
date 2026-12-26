import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Compass, MapPin, ShieldCheck, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { ShareActions } from "@/components/ShareActions";
import { BookPlanButton } from "@/components/BookPlanButton";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { keepListedPlans, listedExperienceIds } from "@/lib/partners/listed";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const siteUrl = getSiteUrl();
  const [raw, listedIds] = await Promise.all([
    prisma.itinerary.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { stops: { include: { experience: true }, orderBy: { stepOrder: "asc" } } },
    }),
    listedExperienceIds(),
  ]);
  const [plan] = keepListedPlans(raw ? [raw] : [], listedIds);

  if (!plan) {
    return { title: "Mumbai Itinerary Not Found", robots: { index: false, follow: false } };
  }

  const canonical = `${siteUrl}/itineraries/${plan.slug || plan.id}`;
  const title = `${plan.title} — ₹${plan.estimatedTotalInr.toLocaleString("en-IN")} Total (${plan.partySize} Guests · 2026)`;

  return {
    title,
    description: `${plan.summary} Includes ${plan.stops.length} timed Mumbai stops under ₹${plan.budgetInr.toLocaleString("en-IN")} total.`,
    alternates: { canonical },
    openGraph: {
      title,
      description: plan.summary,
      url: canonical,
      type: "website",
      siteName: "Freezme Mumbai",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: plan.summary,
    },
  };
}

export default async function ItineraryCanonicalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const siteUrl = getSiteUrl();

  const [raw, listedIds] = await Promise.all([
    prisma.itinerary.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: {
        stops: {
          include: { experience: true },
          orderBy: { stepOrder: "asc" },
        },
      },
    }),
    listedExperienceIds(),
  ]);
  // Plans only show stops a visitor can book; under two of those and the plan is not shown
  const [plan] = keepListedPlans(raw ? [raw] : [], listedIds);

  if (!plan) {
    notFound();
  }

  const canonicalUrl = `${siteUrl}/itineraries/${plan.slug || plan.id}`;
  const perPerson = Math.round(plan.estimatedTotalInr / Math.max(1, plan.partySize));

  const tripSchema = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: plan.title,
    description: plan.summary,
    url: canonicalUrl,
    touristType: plan.mood || "Friends and small groups",
    itinerary: {
      "@type": "ItemList",
      itemListElement: plan.stops.map((s, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `${s.timeLabel} — ${s.experience.title}`,
        url: `${siteUrl}/experiences/${s.experience.slug}`,
      })),
    },
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `What is the total cost of "${plan.title}"?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Estimated total is ₹${plan.estimatedTotalInr.toLocaleString(
            "en-IN"
          )} for ${plan.partySize} guests (approx ₹${perPerson.toLocaleString("en-IN")}/person), inside a ₹${plan.budgetInr.toLocaleString("en-IN")} cap.`,
        },
      },
      {
        "@type": "Question",
        name: "Can I book the whole plan, or just one stop?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Either. Stops that book on Freezme can be held together and paid in one go; stops listed on another booking site link to that listing, where you book and pay. Each stop also has its own page.",
        },
      },
    ],
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(tripSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/itineraries"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A544C] hover:text-[#D94E28]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Mumbai Itineraries
        </Link>
        <span className="font-mono-data text-[11px] uppercase text-[#1B6B4A]">
          Curated Complete Plan · Mumbai
        </span>
      </div>

      <header className="rounded-3xl border border-[#E5DDD0] bg-white p-6 sm:p-9 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#141312] px-3 py-0.5 font-mono-data text-[11px] uppercase text-white">
            {plan.stops.length} Stops
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] border border-[#E5DDD0] px-2.5 py-0.5 font-semibold text-[#141312]">
            <Users className="h-3.5 w-3.5 text-[#D94E28]" />
            {plan.partySize} Guests · ₹{perPerson.toLocaleString("en-IN")}/pp
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-0.5 font-semibold text-[#1B6B4A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Est. ₹{plan.estimatedTotalInr.toLocaleString("en-IN")} (Cap ₹
            {plan.budgetInr.toLocaleString("en-IN")})
          </span>
        </div>

        <h1 className="font-serif-display text-3xl sm:text-5xl text-[#141312] leading-tight">
          {plan.title}
        </h1>
        <p className="text-base text-[#5A544C] leading-relaxed">{plan.summary}</p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <BookPlanButton
            stops={plan.stops.map((stop) => ({
              id: stop.id,
              timeLabel: stop.timeLabel,
              experience: {
                id: stop.experience.id,
                freezmeId: stop.experience.freezmeId,
                slug: stop.experience.slug,
                title: stop.experience.title,
                neighborhood: stop.experience.neighborhood,
              },
            }))}
            partySize={plan.partySize}
            planTitle={plan.title}
            label="Book this plan"
            className="inline-flex items-center gap-2 rounded-xl bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
          />
          <Link
            href={`/explore?prompt=${encodeURIComponent(plan.prompt)}`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#D94E28] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B93D1B] transition"
          >
            <Compass className="h-4 w-4" />
            Customize this plan
          </Link>
          <ShareActions
            path={`/itineraries/${plan.slug || plan.id}`}
            title={plan.title}
            whatsappText={`Check out this timed Mumbai outing plan (₹${plan.estimatedTotalInr.toLocaleString("en-IN")} total for ${plan.partySize}):`}
          />
        </div>
      </header>

      <section className="space-y-4">
        <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
          Timed Stop-by-Stop Route
        </h2>
        <div className="space-y-4">
          {plan.stops.map((stop) => (
            <article
              key={stop.id}
              className="rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden shadow-sm grid grid-cols-1 md:grid-cols-12"
            >
              <Link
                href={`/experiences/${stop.experience.slug}`}
                className="relative h-48 md:h-auto md:col-span-4 bg-[#1A2130] block"
              >
                <Image
                  src={stop.experience.imageUrl}
                  alt={stop.experience.title}
                  fill
                  className="object-cover"
                />
              </Link>
              <div className="md:col-span-8 p-5 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono-data font-bold text-[#D94E28]">
                      <Clock className="h-3.5 w-3.5" />
                      {stop.timeLabel} · {stop.roleLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#5A544C]">
                      <MapPin className="h-3.5 w-3.5 text-[#1B6B4A]" />
                      {stop.experience.neighborhood}
                    </span>
                  </div>
                  <Link href={`/experiences/${stop.experience.slug}`}>
                    <h3 className="font-serif-display text-2xl text-[#141312] hover:text-[#D94E28] transition">
                      {stop.experience.title}
                    </h3>
                  </Link>
                  <p className="text-xs text-[#5A544C] leading-relaxed">{stop.rationale}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE8DC] pt-3">
                  <span className="font-mono-data text-sm font-bold text-[#141312]">
                    Est. ₹{stop.estimatedCostInr.toLocaleString("en-IN")} for {plan.partySize}
                  </span>
                  <Link
                    href={`/experiences/${stop.experience.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#141312] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
                  >
                    See how to book
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <LeadMagnetStrip defaultNeighborhood={plan.stops[0]?.experience.neighborhood || "Bandra West"} />
    </div>
  );
}
