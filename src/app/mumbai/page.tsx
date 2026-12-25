import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { MUMBAI_GUIDES, type MumbaiGuideGroup } from "@/lib/seo/mumbai-guides";

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export const metadata: Metadata = {
  title: "Mumbai Experience Directory — 24 Curated Guides by Mood, Hub & Budget",
  description:
    "Browse 24 curated Mumbai guides across Date Night, Solo Open Tables, Bandra West, Lower Parel, Colaba, Juhu, Comedy, Rooftops, and Under ₹2,000 plans.",
  alternates: {
    canonical: `${getSiteUrl()}/mumbai`,
  },
  openGraph: {
    title: "Mumbai Experience Directory | Freezme",
    description:
      "Every Mumbai mood, neighborhood, budget tier, and category organized into instant bookable guides.",
    url: `${getSiteUrl()}/mumbai`,
    type: "website",
  },
};

const GROUPS: MumbaiGuideGroup[] = ["Occasion", "Neighborhood", "Category & Budget"];

export default function MumbaiGuidesHubPage() {
  const siteUrl = getSiteUrl();

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Mumbai Experience Directory — Freezme",
    url: `${siteUrl}/mumbai`,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: MUMBAI_GUIDES.map((g, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: g.metaTitle,
        url: `${siteUrl}/mumbai/${g.slug}`,
      })),
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionJsonLd) }}
      />

      <header className="rounded-3xl border border-[#E5DDD0] bg-white p-6 sm:p-10 shadow-sm space-y-4">
        <span className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
          Freezme Mumbai Index · {MUMBAI_GUIDES.length} Curated Guides
        </span>
        <h1 className="font-serif-display text-3xl sm:text-5xl text-[#141312] leading-tight">
          What&apos;s Your Next Experience in Mumbai?
        </h1>
        <p className="text-base text-[#5A544C] max-w-3xl">
          Start with your mood, neighborhood, or budget instead of jumping across five apps. Every
          guide shows live slots from verified Mumbai venues, with prices that include all fees, and
          links into solo-friendly Open Social Tables.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28] transition"
          >
            <Sparkles className="h-4 w-4" />
            Launch AI Experience Concierge
          </Link>
          <Link
            href="/itineraries"
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] px-4 py-2.5 text-xs font-semibold text-[#141312] hover:border-[#141312] transition"
          >
            <Layers className="h-4 w-4 text-[#D94E28]" />
            Weekend Itineraries
          </Link>
          <Link
            href="/mumbai/solo-meetups"
            className="inline-flex items-center gap-2 rounded-xl border border-[#1B6B4A]/30 bg-[#F7FCF9] px-4 py-2.5 text-xs font-semibold text-[#1B6B4A] hover:border-[#1B6B4A] transition"
          >
            <ShieldCheck className="h-4 w-4" />
            Open Social Tables
          </Link>
        </div>
      </header>

      {GROUPS.map((groupName) => {
        const items = MUMBAI_GUIDES.filter((g) => g.group === groupName);
        return (
          <section key={groupName} className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-2">
              <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312] flex items-center gap-2">
                <Compass className="h-5 w-5 text-[#D94E28]" />
                By {groupName} ({items.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {items.map((g) => (
                <Link
                  key={g.slug}
                  href={`/mumbai/${g.slug}`}
                  className="group rounded-2xl border border-[#E5DDD0] bg-white p-5 hover:border-[#D94E28] transition flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#D94E28]">
                      /mumbai/{g.slug}
                    </span>
                    <h3 className="font-bold text-base text-[#141312] group-hover:text-[#D94E28] transition leading-snug">
                      {g.metaTitle}
                    </h3>
                    <p className="text-xs text-[#5A544C] line-clamp-2">{g.intro}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#141312] group-hover:text-[#D94E28]">
                    Explore Guide <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
