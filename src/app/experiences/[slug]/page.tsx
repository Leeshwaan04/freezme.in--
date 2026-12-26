import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getLiveComparedOffers } from "@/lib/partners/registry";
import { verifiedPartnerWhere } from "@/lib/partners/verified";
import { listedExperienceWhere } from "@/lib/partners/listed";
import { externalListingsFor, PLATFORM_NAMES } from "@/lib/partners/external-listings";
import { ExperienceDetailClient } from "@/components/ExperienceDetailClient";
import { ShareActions } from "@/components/ShareActions";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { moodTagLabel } from "@/lib/mood-labels";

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
  const siteUrl = getSiteUrl();
  const exp = await prisma.experienceCatalog.findFirst({
    where: { AND: [{ OR: [{ slug }, { freezmeId: slug }, { id: slug }] }, listedExperienceWhere()] },
  });

  if (!exp) {
    return {
      title: "Experience Not Found",
      robots: { index: false, follow: false },
    };
  }

  const lowestSlot = await prisma.liveInventorySlot.findFirst({
    where: {
      experienceId: exp.id,
      availableUnits: { gt: 0 },
      expiresAt: { gt: new Date() },
      startsAt: { gt: new Date() },
      partner: verifiedPartnerWhere,
    },
    orderBy: { finalPriceInr: "asc" },
    select: { finalPriceInr: true },
  });
  const canonical = `${siteUrl}/experiences/${exp.slug}`;
  // Only quote a price a venue has confirmed on Freezme; link-out prices live on the other site
  const listings = externalListingsFor(exp.freezmeId);
  const title = lowestSlot
    ? `${exp.title}, ${exp.neighborhood} — From ₹${lowestSlot.finalPriceInr.toLocaleString("en-IN")} (2026)`
    : `${exp.title}, ${exp.neighborhood}, Mumbai`;
  const description = lowestSlot
    ? `${exp.subtitle} In ${exp.neighborhood}, Mumbai, from ₹${lowestSlot.finalPriceInr.toLocaleString("en-IN")} per person.`
    : `${exp.subtitle}. ${listings.length > 0 ? `Book on ${Array.from(new Set(listings.map((l) => PLATFORM_NAMES[l.platform]))).join(" or ")}.` : ""}`.trim();

  return {
    title,
    description,
    keywords: [
      exp.title,
      `${exp.subcategory} in ${exp.neighborhood}`,
      `${exp.neighborhood} Mumbai experiences`,
      ...exp.vibeKeywords.slice(0, 4),
    ],
    alternates: { canonical },
    openGraph: {
      title: `${title} | Freezme Mumbai`,
      description,
      url: canonical,
      type: "website",
      siteName: "Freezme Mumbai",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | Freezme`,
      description,
    },
  };
}

export default async function ExperienceCanonicalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const siteUrl = getSiteUrl();

  const exp = await prisma.experienceCatalog.findFirst({
    where: { AND: [{ OR: [{ slug }, { freezmeId: slug }, { id: slug }] }, listedExperienceWhere()] },
    include: {
      primaryPartner: true,
      outgoingEdges: {
        where: { toExperience: listedExperienceWhere() },
        include: { toExperience: true },
        orderBy: { weight: "desc" },
      },
      groupPlanItems: {
        include: {
          groupPlan: {
            include: { participants: true },
          },
        },
        take: 6,
      },
    },
  });

  if (!exp) {
    notFound();
  }

  const liveComparison = await getLiveComparedOffers(exp.id);
  const externalListings = externalListingsFor(exp.freezmeId);
  // Booked on another site only: their prices and refund terms apply, not Freezme's.
  const linkOutOnly = liveComparison.offers.length === 0 && externalListings.length > 0;
  const linkOutSites = Array.from(
    new Set(externalListings.map((l) => PLATFORM_NAMES[l.platform]))
  ).join(" or ");
  const canonicalUrl = `${siteUrl}/experiences/${exp.slug}`;

  const openTables = Array.from(
    new Map(
      exp.groupPlanItems
        .map((item) => item.groupPlan)
        .filter((plan) => plan.isOpenMeetup)
        .map((plan) => [plan.id, plan])
    ).values()
  );

  const prices = liveComparison.offers.map((o) => o.finalPriceInr);
  const lowPrice = prices.length > 0 ? Math.min(...prices) : exp.indicativePriceInr;
  const highPrice = prices.length > 0 ? Math.max(...prices) : exp.indicativePriceInr;
  const defaultStartIso = liveComparison.offers[0]?.startsAt || liveComparison.checkedAt;

  const schemaEntity =
    exp.category === "DINING"
      ? {
          "@context": "https://schema.org",
          "@type": "Restaurant",
          name: exp.title,
          description: exp.description,
          image: `${siteUrl}${exp.imageUrl}`,
          url: canonicalUrl,
          servesCuisine: exp.subcategory,
          priceRange: linkOutOnly ? undefined : `₹${lowPrice} - ₹${highPrice}`,
          address: {
            "@type": "PostalAddress",
            streetAddress: exp.address,
            addressLocality: "Mumbai",
            addressRegion: "MH",
            addressCountry: "IN",
          },
          geo: {
            "@type": "GeoCoordinates",
            latitude: exp.latitude,
            longitude: exp.longitude,
          },
          aggregateRating:
            exp.reviewCount > 0
              ? {
                  "@type": "AggregateRating",
                  ratingValue: exp.rating,
                  reviewCount: exp.reviewCount,
                }
              : undefined,
        }
      : liveComparison.offers.length === 0
        ? {
            "@context": "https://schema.org",
            "@type": "TouristAttraction",
            name: exp.title,
            description: exp.description,
            image: `${siteUrl}${exp.imageUrl}`,
            url: canonicalUrl,
            address: {
              "@type": "PostalAddress",
              streetAddress: exp.address,
              addressLocality: "Mumbai",
              addressRegion: "MH",
              addressCountry: "IN",
            },
            geo: {
              "@type": "GeoCoordinates",
              latitude: exp.latitude,
              longitude: exp.longitude,
            },
            aggregateRating:
              exp.reviewCount > 0
                ? { "@type": "AggregateRating", ratingValue: exp.rating, reviewCount: exp.reviewCount }
                : undefined,
          }
        : {
          "@context": "https://schema.org",
          "@type": "Event",
          name: exp.title,
          description: exp.description,
          image: `${siteUrl}${exp.imageUrl}`,
          url: canonicalUrl,
          startDate: defaultStartIso,
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          eventStatus: "https://schema.org/EventScheduled",
          location: {
            "@type": "Place",
            name: `${exp.neighborhood} · ${exp.title}`,
            address: {
              "@type": "PostalAddress",
              streetAddress: exp.address,
              addressLocality: "Mumbai",
              addressRegion: "MH",
              addressCountry: "IN",
            },
            geo: {
              "@type": "GeoCoordinates",
              latitude: exp.latitude,
              longitude: exp.longitude,
            },
          },
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "INR",
            lowPrice,
            highPrice,
            offerCount: liveComparison.offers.length,
            availability: "https://schema.org/InStock",
            url: canonicalUrl,
          },
          aggregateRating:
            exp.reviewCount > 0
              ? {
                  "@type": "AggregateRating",
                  ratingValue: exp.rating,
                  reviewCount: exp.reviewCount,
                }
              : undefined,
        };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Freezme Mumbai",
        item: siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: `${exp.neighborhood} Guide`,
        item: `${siteUrl}/mumbai/this-weekend`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: exp.title,
        item: canonicalUrl,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `How much does ${exp.title} in ${exp.neighborhood} cost?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: linkOutOnly
            ? `Prices are shown on ${linkOutSites}, where you book. Freezme doesn't set or take the price.`
            : `${exp.title} starts from ₹${lowPrice.toLocaleString("en-IN")} per person on Freezme.`,
        },
      },
      {
        "@type": "Question",
        name: `Where is ${exp.title} located and what is the duration?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Located at ${exp.address} (${exp.neighborhood}, Mumbai). Typical session duration is ${exp.durationMinutes} minutes for ${exp.minGroupSize}–${exp.maxGroupSize} guests.`,
        },
      },
      {
        "@type": "Question",
        name: `Can I cancel or get a refund for ${exp.title}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: linkOutOnly
            ? `You book and pay on ${linkOutSites}, so their cancellation and refund terms apply. Freezme does not take your payment for this experience.`
            : "All Freezme bookings are final sale. Please check the date, time and number of guests before you pay. Your seats are held for 10 minutes while you complete payment.",
        },
      },
    ],
  };

  const clientExperience = {
    id: exp.id,
    freezmeId: exp.freezmeId,
    slug: exp.slug,
    title: exp.title,
    subtitle: exp.subtitle,
    description: exp.description,
    category: exp.category,
    subcategory: exp.subcategory,
    moodTags: exp.moodTags,
    neighborhood: exp.neighborhood,
    address: exp.address,
    imageUrl: exp.imageUrl,
    durationMinutes: exp.durationMinutes,
    indicativePriceInr: exp.indicativePriceInr,
    cancellationPolicy: exp.cancellationPolicy,
    refundableUntilHours: exp.refundableUntilHours,
    rating: exp.rating,
    reviewCount: exp.reviewCount,
    primaryPartner: {
      id: exp.primaryPartner.id,
      code: exp.primaryPartner.code,
      name: exp.primaryPartner.name,
      adapterType: exp.primaryPartner.adapterType,
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(schemaEntity) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5A544C]">
          <Link href="/explore" className="inline-flex items-center gap-1 hover:text-[#D94E28] font-medium">
            <ArrowLeft className="h-3.5 w-3.5" />
            Mumbai Discovery
          </Link>
          <span>/</span>
          <Link href="/mumbai/this-weekend" className="hover:text-[#D94E28]">
            {exp.category}
          </Link>
          <span>/</span>
          <span className="text-[#141312] font-semibold">{exp.neighborhood}</span>
        </nav>

      </div>

      {/* Hero Editorial Card */}
      <article className="overflow-hidden rounded-3xl border border-[#E5DDD0] bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative h-64 sm:h-80 lg:h-auto lg:col-span-5 bg-[#EFE8DC]">
            <Image
              src={exp.imageUrl}
              alt={`${exp.title} in ${exp.neighborhood}, Mumbai`}
              fill
              className="object-cover"
              priority
            />
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#141312] px-3 py-0.5 font-mono-data text-[11px] uppercase tracking-wider text-white">
                  {exp.category} · {exp.subcategory}
                </span>
                {exp.reviewCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] border border-[#E5DDD0] px-2.5 py-0.5 text-xs font-semibold text-[#141312]">
                    <Star className="h-3.5 w-3.5 fill-[#D94E28] text-[#D94E28]" />
                    {exp.rating.toFixed(1)} ({exp.reviewCount})
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1B6B4A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#1B6B4A]">
                  <MapPin className="h-3.5 w-3.5" />
                  {exp.neighborhood}, Mumbai
                </span>
              </div>

              <h1 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl text-[#141312] leading-tight">
                {exp.title}
              </h1>

              <p className="text-base sm:text-lg font-medium text-[#5A544C]">{exp.subtitle}</p>
              <p className="text-sm leading-relaxed text-[#3A352F]">{exp.description}</p>
            </div>

            <div className="space-y-3 border-t border-[#EFE8DC] pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#FAF6F0] p-3">
                  <p className="font-mono-data uppercase text-[10px] text-[#5A544C]">
                    Venue Address
                  </p>
                  <p className="font-semibold text-[#141312] mt-0.5">{exp.address}</p>
                </div>
                <div className="rounded-xl bg-[#FAF6F0] p-3">
                  <p className="font-mono-data uppercase text-[10px] text-[#5A544C]">
                    Duration &amp; Group
                  </p>
                  <p className="font-semibold text-[#141312] mt-0.5 inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#D94E28]" />
                    {exp.durationMinutes} min · <Users className="h-3.5 w-3.5 text-[#D94E28]" />{" "}
                    {exp.minGroupSize}–{exp.maxGroupSize}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF6F0] p-3">
                  <p className="font-mono-data uppercase text-[10px] text-[#5A544C]">
                    Booking terms
                  </p>
                  <p className="font-semibold text-[#141312] mt-0.5 inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1B6B4A] shrink-0" />
                    <span>
                      {linkOutOnly
                        ? `Booked and paid on ${linkOutSites}`
                        : "All bookings are final sale"}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {exp.moodTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[#E5DDD0] px-2.5 py-0.5 font-mono-data text-[11px] text-[#5A544C]"
                    >
                      #{moodTagLabel(tag)}
                    </span>
                  ))}
                </div>

                <Link
                  href={`/explore?prompt=${encodeURIComponent(
                    `Plan an unforgettable evening around ${exp.title} in ${exp.neighborhood}`
                  )}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF6F0] border border-[#D94E28]/40 px-3.5 py-2 text-xs font-semibold text-[#D94E28] hover:bg-[#D94E28] hover:text-white transition"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Build an evening plan around this
                </Link>
              </div>
              <div className="pt-1">
                <ShareActions
                  path={`/experiences/${exp.slug}`}
                  title={exp.title}
                  whatsappText={
                    linkOutOnly
                      ? `Check out ${exp.title} in ${exp.neighborhood}, Mumbai, on Freezme:`
                      : `Check out ${exp.title} in ${exp.neighborhood}, Mumbai (from ₹${lowPrice}/pp) on Freezme:`
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Bookable slots */}
      <ExperienceDetailClient
        experience={clientExperience}
        initialOffers={liveComparison.offers}
        checkedAt={liveComparison.checkedAt}
        externalListings={externalListings}
      />

      {/* Quick Answers / Venue FAQs */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FAF6F0] p-5 sm:p-6 space-y-4">
        <h2 className="font-serif-display text-2xl text-[#141312]">
          Frequently Asked Questions · {exp.title}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {faqSchema.mainEntity.map((q) => (
            <div key={q.name} className="rounded-xl border border-[#E5DDD0] bg-white p-4 space-y-1.5">
              <h3 className="font-bold text-[#141312]">{q.name}</h3>
              <p className="text-[#5A544C] leading-relaxed">{q.acceptedAnswer.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Open Social Tables Featuring This Experience */}
      {openTables.length > 0 && (
        <section className="rounded-2xl border border-[#1B6B4A]/30 bg-[#F7FCF9] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#1B6B4A]">
                Don&apos;t Go Alone · Open Social Tables
              </p>
              <h2 className="font-serif-display text-2xl text-[#141312]">
                Join a Verified Mumbai Group Table Here
              </h2>
            </div>
            <Link
              href="/mumbai/solo-meetups"
              className="text-xs font-semibold text-[#1B6B4A] hover:underline"
            >
              Browse all Open Tables →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {openTables.map((plan) => {
              const claimed = plan.participants.reduce((acc, p) => acc + p.seatsReserved, 0);
              const seatsLeft = Math.max(0, plan.partySize - claimed);
              return (
                <Link
                  key={plan.id}
                  href={`/plans/${plan.slug}`}
                  className="rounded-2xl border border-[#D4E6DC] bg-white p-4 hover:border-[#1B6B4A] transition space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#141312]">{plan.title}</span>
                    <span className="rounded-full bg-[#1B6B4A]/10 px-2.5 py-0.5 font-mono-data text-[11px] font-semibold text-[#1B6B4A]">
                      {seatsLeft} seats open
                    </span>
                  </div>
                  <p className="text-xs text-[#5A544C]">
                    {plan.targetDateLabel} · Est. ₹{plan.budgetPerPersonInr.toLocaleString("en-IN")}
                    /pp · Host {plan.creatorName}
                  </p>
                  {plan.meetingPointNote && (
                    <p className="text-[11px] text-[#1B6B4A] font-medium">
                      Verified Public Venue: {plan.meetingPointNote}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Experience Graph Pairings */}
      {exp.outgoingEdges.length > 0 && (
        <section className="space-y-4">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Pairs well with
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
              What Mumbai Locals Pair Next
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {exp.outgoingEdges.map((edge) => (
              <Link
                key={edge.id}
                href={`/experiences/${edge.toExperience.slug}`}
                className="group rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden hover:border-[#D94E28] transition flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-36 bg-[#EFE8DC]">
                    <Image
                      src={edge.toExperience.imageUrl}
                      alt={edge.toExperience.title}
                      fill
                      className="object-cover group-hover:scale-[1.02] transition"
                    />
                  </div>
                  <div className="p-4 space-y-1.5">
                    <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#D94E28]">
                      {edge.relationType.replace(/_/g, " ")} · {edge.toExperience.neighborhood}
                    </span>
                    <h3 className="font-bold text-base text-[#141312] group-hover:text-[#D94E28] transition">
                      {edge.toExperience.title}
                    </h3>
                    <p className="text-xs text-[#5A544C]">{edge.reason}</p>
                  </div>
                </div>
                <div className="px-4 pb-4 flex items-center justify-between text-xs font-semibold text-[#141312]">
                  <span>{edge.toExperience.subcategory}</span>
                  <span className="inline-flex items-center gap-1 text-[#D94E28]">
                    See details <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <LeadMagnetStrip
        defaultNeighborhood={exp.neighborhood}
        defaultMood={exp.moodTags[0] || "date-night"}
        compactTitle={
          linkOutOnly
            ? `Get more ${exp.neighborhood} picks by email`
            : `Want ₹200 Off ${exp.title} or ${exp.neighborhood} Picks?`
        }
      />
    </div>
  );
}
