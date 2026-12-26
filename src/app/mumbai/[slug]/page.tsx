import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  MapPin,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { discoverExperiences } from "@/lib/search/discovery";
import { getMumbaiGuide, MUMBAI_GUIDES } from "@/lib/seo/mumbai-guides";
import { ShareActions } from "@/components/ShareActions";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { PLATFORM_NAMES, type ExternalListing } from "@/lib/partners/external-listings";

function siteNamesOf(listings: ExternalListing[]): string {
  return Array.from(new Set(listings.map((l) => PLATFORM_NAMES[l.platform]))).join(" or ");
}

export const dynamic = "force-dynamic";

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getMumbaiGuide(slug);
  const siteUrl = getSiteUrl();

  if (!guide) {
    return {
      title: "Mumbai Guide Not Found",
      robots: { index: false, follow: false },
    };
  }

  const canonical = `${siteUrl}/mumbai/${guide.slug}`;
  const ctrTitle = `${guide.metaTitle} (2026) | Freezme Mumbai`;

  return {
    title: ctrTitle,
    description: guide.metaDescription,
    keywords: guide.keywords,
    alternates: { canonical },
    openGraph: {
      title: ctrTitle,
      description: guide.metaDescription,
      url: canonical,
      type: "website",
      siteName: "Freezme Mumbai",
    },
    twitter: {
      card: "summary_large_image",
      title: ctrTitle,
      description: guide.metaDescription,
    },
  };
}

export default async function MumbaiGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getMumbaiGuide(slug);
  if (!guide) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/mumbai/${guide.slug}`;

  let discovery = await discoverExperiences({
    ...guide.discoverFilter,
    partySize: guide.discoverFilter.partySize ?? 2,
    radiusKm: guide.discoverFilter.neighborhood ? 7 : 25,
    logSearch: false,
  });

  if (guide.discoverFilter.neighborhood && discovery.items.length < 2) {
    discovery = await discoverExperiences({
      ...guide.discoverFilter,
      partySize: guide.discoverFilter.partySize ?? 2,
      radiusKm: 15,
      logSearch: false,
    });
  }

  const openTables = guide.onlyOpenTables
    ? await prisma.groupPlan.findMany({
        where: { isOpenMeetup: true },
        include: {
          items: { include: { experience: true } },
          participants: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      })
    : [];

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: guide.h1,
    description: guide.metaDescription,
    url: canonicalUrl,
    itemListElement: guide.onlyOpenTables
      ? openTables.map((plan, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: plan.title,
          url: `${siteUrl}/plans/${plan.slug}`,
        }))
      : discovery.items.slice(0, 12).map((exp, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: exp.title,
          url: `${siteUrl}/experiences/${exp.slug}`,
        })),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Freezme Mumbai", item: siteUrl },
      { "@type": "ListItem", position: 2, name: guide.metaTitle, item: canonicalUrl },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  const siblingGuides = MUMBAI_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 9);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
      />

      {/* Header */}
      <header className="rounded-3xl border border-[#E5DDD0] bg-white p-6 sm:p-10 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A544C] hover:text-[#D94E28]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Plan my evening
          </Link>
          <span className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            {guide.eyebrow}
          </span>
        </div>

        <h1 className="font-serif-display text-3xl sm:text-5xl text-[#141312] leading-[1.08] max-w-4xl">
          {guide.h1}
        </h1>

        <p className="text-base sm:text-lg text-[#5A544C] max-w-3xl leading-relaxed">
          {guide.intro}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href={`/explore?prompt=${encodeURIComponent(guide.conciergePrompt)}`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#141312] px-5 py-3 text-sm font-semibold text-white hover:bg-[#D94E28] transition"
          >
            <Compass className="h-4 w-4" />
            Plan this: &ldquo;{guide.conciergePrompt}&rdquo;
          </Link>
          <Link
            href="/plans"
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] px-4 py-3 text-sm font-semibold text-[#141312] hover:border-[#141312] transition"
          >
            <Users className="h-4 w-4 text-[#1B6B4A]" />
            Open Group Plans &amp; Social Tables
          </Link>
        </div>

        <ShareActions
          path={`/mumbai/${guide.slug}`}
          title={guide.metaTitle}
          whatsappText={`${guide.metaTitle} on Freezme Mumbai:`}
        />
      </header>

      {/* Open Social Tables Section (highlighted for solo-meetups) */}
      {openTables.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#1B6B4A]">
                Verified Public Venues · Group Safety Charter
              </p>
              <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
                Live Mumbai Open Social Tables ({openTables.length})
              </h2>
            </div>
            <p className="text-xs text-[#5A544C]">
              Every Open Table meets exclusively at verified commercial Mumbai venues.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {openTables.map((plan) => {
              const claimed = plan.participants.reduce((acc, p) => acc + p.seatsReserved, 0);
              const seatsLeft = Math.max(0, plan.partySize - claimed);
              const leadExp = plan.items[0]?.experience;
              return (
                <article
                  key={plan.id}
                  className="rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden shadow-sm flex flex-col justify-between"
                >
                  <div>
                    {leadExp && (
                      <div className="relative h-44 bg-[#EFE8DC]">
                        <Image
                          src={leadExp.imageUrl}
                          alt={plan.title}
                          fill
                          className="object-cover"
                        />
                        <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[#1B6B4A] inline-flex items-center gap-1 shadow-sm">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verified Public Venue
                        </span>
                      </div>
                    )}
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#5A544C]">
                        <span className="font-mono-data uppercase text-[#D94E28]">
                          {plan.neighborhood || "Mumbai"}
                        </span>
                        <span className="rounded-full bg-[#1B6B4A]/10 px-2.5 py-0.5 font-mono-data text-[11px] font-semibold text-[#1B6B4A]">
                          {seatsLeft} / {plan.partySize} seats open
                        </span>
                      </div>
                      <h3 className="font-serif-display text-2xl text-[#141312] leading-snug">
                        {plan.title}
                      </h3>
                      <p className="text-xs text-[#5A544C]">
                        {plan.meetupVibe || "Open crew hosted via Freezme Mumbai"}
                      </p>
                      <p className="text-xs font-medium text-[#141312]">
                        {plan.targetDateLabel} · Est. ₹
                        {plan.budgetPerPersonInr.toLocaleString("en-IN")}/pp
                      </p>
                      {plan.meetingPointNote && (
                        <p className="rounded-lg bg-[#FAF6F0] px-3 py-2 text-[11px] text-[#3A352F]">
                          Meeting point: {plan.meetingPointNote}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <Link
                      href={`/plans/${plan.slug}`}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#141312] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1B6B4A] transition"
                    >
                      Inspect Table &amp; Claim Seat
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Matched Mumbai Experiences */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Bookable near {discovery.anchorLabel}
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
              Matched Bookable Experiences ({discovery.items.length})
            </h2>
          </div>
        </div>

        {discovery.items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#D9CEBE] bg-[#FAF6F0] p-6 text-sm text-[#5A544C]">
            Nothing for this guide can be booked online yet. We only list places you can actually
            book.{" "}
            <Link href="/mumbai" className="font-semibold text-[#D94E28] hover:underline">
              See other Mumbai guides
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {discovery.items.map((exp) => (
            <article
              key={exp.id}
              className="group rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden shadow-sm hover:border-[#D94E28] transition flex flex-col justify-between"
            >
              <div>
                <Link href={`/experiences/${exp.slug}`} className="block relative h-48 bg-[#EFE8DC]">
                  <Image
                    src={exp.imageUrl}
                    alt={`${exp.title} in ${exp.neighborhood}`}
                    fill
                    className="object-cover group-hover:scale-[1.02] transition"
                  />
                  <div className="absolute top-3 left-3 flex gap-1.5">
                    <span className="rounded-full bg-[#141312]/90 px-2.5 py-0.5 font-mono-data text-[10px] uppercase tracking-wider text-white">
                      {exp.category}
                    </span>
                    {exp.reviewCount > 0 && (
                      <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#141312] inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-[#D94E28] text-[#D94E28]" />
                        {exp.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                </Link>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#5A544C]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#1B6B4A]">
                      <MapPin className="h-3.5 w-3.5" />
                      {exp.neighborhood} · {exp.distanceKm} km
                    </span>
                    <span className="font-mono-data text-[11px]">
                      {exp.supplierCount > 0 ? "Bookable now" : "Not yet bookable"}
                    </span>
                  </div>

                  <Link href={`/experiences/${exp.slug}`} className="block">
                    <h3 className="font-serif-display text-2xl text-[#141312] group-hover:text-[#D94E28] transition leading-snug">
                      {exp.title}
                    </h3>
                  </Link>

                  <p className="text-xs text-[#5A544C] line-clamp-2">{exp.subtitle}</p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 border-t border-[#F4EFE6] flex items-center justify-between">
                <div>
                  {exp.hasLiveInventory || exp.externalListings.length === 0 ? (
                    <p className="font-mono-data text-base font-bold text-[#141312]">
                      ₹{(exp.lowestLivePriceInr ?? exp.indicativePriceInr).toLocaleString("en-IN")}
                      <span className="text-[11px] font-normal text-[#5A544C]">/pp</span>
                    </p>
                  ) : (
                    <p className="text-sm font-semibold text-[#141312]">{exp.subcategory}</p>
                  )}
                  <p className="text-[11px] text-[#5A544C]">
                    {exp.hasLiveInventory
                      ? exp.nextSlotLabel || "Live slots"
                      : exp.externalListings.length > 0
                        ? `Booked on ${siteNamesOf(exp.externalListings)}`
                        : "Not bookable yet"}
                  </p>
                </div>

                <Link
                  href={`/experiences/${exp.slug}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#FAF6F0] border border-[#E5DDD0] px-3.5 py-2 text-xs font-semibold text-[#141312] group-hover:bg-[#141312] group-hover:text-white transition"
                >
                  {exp.hasLiveInventory ? <>See slots &amp; book</> : "How to book"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Editorial FAQs (FAQPage Rich Result Schema) */}
      {guide.faqs.length > 0 && (
        <section className="rounded-2xl border border-[#E5DDD0] bg-white p-6 space-y-4">
          <h2 className="font-serif-display text-2xl text-[#141312]">
            Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {guide.faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] p-4 space-y-1.5"
              >
                <h3 className="font-bold text-[#141312]">{faq.question}</h3>
                <p className="text-[#5A544C] leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sibling Guide Clusters for Internal Linking */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FAF6F0] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif-display text-2xl text-[#141312]">
            Explore More Mumbai Experience Guides
          </h2>
          <Link href="/mumbai" className="text-xs font-semibold text-[#D94E28] hover:underline">
            View all {MUMBAI_GUIDES.length} Mumbai guides →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {siblingGuides.map((g) => (
            <Link
              key={g.slug}
              href={`/mumbai/${g.slug}`}
              className="rounded-xl border border-[#E5DDD0] bg-white p-4 hover:border-[#D94E28] transition flex items-center justify-between gap-2"
            >
              <div>
                <p className="font-mono-data text-[10px] uppercase text-[#D94E28]">
                  {g.eyebrow.split("·")[0]}
                </p>
                <p className="text-sm font-bold text-[#141312] mt-0.5">{g.metaTitle}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#5A544C] shrink-0" />
            </Link>
          ))}
        </div>
      </section>

      <LeadMagnetStrip
        defaultNeighborhood={guide.discoverFilter.neighborhood || "Bandra West"}
        defaultMood={guide.discoverFilter.mood || "date-night"}
      />
    </div>
  );
}
