import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import { getLiveComparedOffers, type ComparedOffer } from "@/lib/partners/registry";
import { ShareActions } from "@/components/ShareActions";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export const metadata: Metadata = {
  title: "Mumbai Convenience Fee & Ticket Price Comparison Index",
  description:
    "Live comparison of base ticket prices and convenience fees across Direct zero-fee venues, BookMyShow, and District in Mumbai.",
  alternates: {
    canonical: `${getSiteUrl()}/compare-fees`,
  },
  openGraph: {
    title: "Mumbai Live Convenience Fee Comparison Index | Freezme",
    description:
      "See where Direct Merchant booking saves ₹60–₹180+ per ticket in convenience fees across Mumbai comedy, dining, cinema, karting & concerts.",
    url: `${getSiteUrl()}/compare-fees`,
    type: "website",
  },
};

export default async function CompareFeesIndexPage() {
  const experiences = await prisma.experienceCatalog.findMany({
    orderBy: [{ isFeatured: "desc" }, { rating: "desc" }],
    take: 14,
  });

  const rows = await Promise.all(
    experiences.map(async (exp) => {
      const live = await getLiveComparedOffers(exp.id);
      const offers: ComparedOffer[] = live.offers;
      if (offers.length === 0) return null;

      const sortedByPrice = [...offers].sort((a, b) => a.finalPriceInr - b.finalPriceInr);
      const cheapest = sortedByPrice[0];
      const priciest = sortedByPrice[sortedByPrice.length - 1];
      const direct = offers.find((o) => o.partnerCode === "direct-merchant");
      const maxFee = Math.max(...offers.map((o) => o.convenienceFeeInr));
      const savingsPerTicket = Math.max(0, priciest.finalPriceInr - cheapest.finalPriceInr);

      return {
        exp,
        offerCount: offers.length,
        cheapest,
        priciest,
        direct,
        maxFee,
        savingsPerTicket,
      };
    })
  );

  const validRows = rows.filter((r): r is NonNullable<typeof r> => Boolean(r));
  const avgSavings =
    validRows.length > 0
      ? Math.round(validRows.reduce((s, r) => s + r.savingsPerTicket, 0) / validRows.length)
      : 0;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "How much can I save comparing Mumbai experience suppliers on Freezme?",
        acceptedAnswer: {
          "@type": "Answer",
          text: `Across ${validRows.length} active Mumbai experiences, comparing Direct Merchant slots against third-party ticketing partners surfaces an average price difference of ₹${avgSavings.toLocaleString(
            "en-IN"
          )} per ticket.`,
        },
      },
      {
        "@type": "Question",
        name: "Do Direct Merchant listings on Freezme charge convenience fees?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Direct Merchant Partner Portal slots carry ₹0 convenience fee, whereas third-party ticketing channels typically add convenience fees per ticket.",
        },
      },
    ],
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A544C] hover:text-[#D94E28]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Discovery
        </Link>
        <span className="font-mono-data text-[11px] uppercase tracking-wider text-[#1B6B4A]">
          Live Multi-Adapter Price Benchmark
        </span>
      </div>

      <header className="rounded-3xl border border-[#E5DDD0] bg-white p-6 sm:p-9 shadow-sm space-y-4">
        <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
          USP 3 Benchmark · Direct vs Ticketing Apps
        </p>
        <h1 className="font-serif-display text-3xl sm:text-5xl text-[#141312] leading-tight">
          Mumbai Convenience Fee &amp; Price Comparison Index
        </h1>
        <p className="text-base text-[#5A544C] max-w-3xl">
          Live snapshot across {validRows.length} Mumbai venues comparing Direct zero-fee slots
          against participating partner feeds. Average spread across suppliers:{" "}
          <strong className="text-[#141312]">₹{avgSavings.toLocaleString("en-IN")}/ticket</strong>.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <ShareActions
            path="/compare-fees"
            title="Mumbai Convenience Fee Comparison Index"
            whatsappText="Compare Mumbai ticket prices & convenience fees across Direct, BookMyShow & District on Freezme:"
          />
          <Link
            href="/mumbai"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#141312] hover:border-[#141312]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#D94E28]" />
            Browse Mumbai Guides
          </Link>
        </div>
      </header>

      <section className="rounded-2xl border border-[#E5DDD0] bg-white overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6F0] border-b border-[#E5DDD0] font-mono-data text-[11px] uppercase text-[#5A544C]">
              <tr>
                <th className="py-3.5 px-4">Mumbai Experience</th>
                <th className="py-3.5 px-4">Suppliers</th>
                <th className="py-3.5 px-4">Lowest All-In</th>
                <th className="py-3.5 px-4">Highest Fee Seen</th>
                <th className="py-3.5 px-4">Max Savings / Ticket</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DC]">
              {validRows.map((row) => (
                <tr key={row.exp.id} className="hover:bg-[#FAF6F0]/60 transition">
                  <td className="py-3.5 px-4">
                    <Link
                      href={`/experiences/${row.exp.slug}`}
                      className="font-bold text-sm text-[#141312] hover:text-[#D94E28]"
                    >
                      {row.exp.title}
                    </Link>
                    <p className="text-[11px] text-[#5A544C]">
                      {row.exp.neighborhood} · {row.exp.category}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 font-mono-data text-[#141312]">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#D94E28]" />
                      {row.offerCount}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-mono-data font-bold text-[#1B6B4A]">
                      ₹{row.cheapest.finalPriceInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-[#5A544C]">{row.cheapest.supplierDisplayName}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono-data text-[#5A544C]">
                    ₹{row.maxFee.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3.5 px-4">
                    {row.savingsPerTicket > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-0.5 font-mono-data font-semibold text-[#1B6B4A]">
                        <ShieldCheck className="h-3 w-3" />
                        Save ₹{row.savingsPerTicket.toLocaleString("en-IN")}
                      </span>
                    ) : (
                      <span className="text-[#5A544C]">Unified Rate</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <Link
                      href={`/experiences/${row.exp.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#141312] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#D94E28] transition"
                    >
                      Compare <ArrowRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <LeadMagnetStrip compactTitle="Get Zero-Fee Alerts + ₹200 Off (FREEZME200)" />
    </div>
  );
}
