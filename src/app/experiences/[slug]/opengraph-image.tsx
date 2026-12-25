import { ImageResponse } from "next/og";
import { prisma } from "@/lib/db";
import { getLiveComparedOffers } from "@/lib/partners/registry";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ExperienceOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const exp = await prisma.experienceCatalog
    .findFirst({
      where: { OR: [{ slug }, { freezmeId: slug }, { id: slug }] },
    })
    .catch(() => null);

  let lowPrice = exp?.indicativePriceInr ?? 999;
  let supplierCount = 0;
  if (exp) {
    try {
      const live = await getLiveComparedOffers(exp.id);
      if (live.offers.length > 0) {
        lowPrice = Math.min(...live.offers.map((o) => o.finalPriceInr));
        supplierCount = live.offers.length;
      }
    } catch {
      // Fallback to indicative catalog price
    }
  }

  const locationLabel = `${exp?.neighborhood || "Mumbai"} | ${exp?.category || "EXPERIENCE"}`;
  const ratingLabel = exp && exp.reviewCount > 0 ? `${exp.rating.toFixed(1)}/5 · ${exp.reviewCount} reviews` : "Mumbai experience";
  const titleText = exp?.title || "Curated Mumbai Experience";
  const subtitleText =
    exp?.subtitle || "Discover, plan and book on Freezme Mumbai.";
  const priceText = `From Rs.${lowPrice.toLocaleString("en-IN")}/pp`;
  const supplierText = supplierCount > 0 ? "Bookable now" : "Coming soon";

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#141312",
          color: "#FAF7F2",
          padding: "56px 64px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                display: "flex",
                backgroundColor: "#D94E28",
                color: "#FFFFFF",
                fontSize: "20px",
                fontWeight: 700,
                padding: "8px 18px",
                borderRadius: "999px",
              }}
            >
              FREEZME.IN | MUMBAI
            </div>
            <div
              style={{
                display: "flex",
                color: "#E5DDD0",
                fontSize: "22px",
                fontWeight: 600,
              }}
            >
              {locationLabel}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              backgroundColor: "#1B6B4A",
              color: "#FFFFFF",
              fontSize: "22px",
              fontWeight: 700,
              padding: "8px 18px",
              borderRadius: "12px",
            }}
          >
            {ratingLabel}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "56px",
              fontWeight: 800,
              lineHeight: 1.08,
              color: "#FFFFFF",
              maxWidth: "1020px",
            }}
          >
            {titleText}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "26px",
              color: "#D9CEBE",
              lineHeight: 1.35,
              maxWidth: "980px",
            }}
          >
            {subtitleText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #2E2B27",
            paddingTop: "28px",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: "14px" }}>
            <div style={{ display: "flex", fontSize: "42px", fontWeight: 800, color: "#F4D08A" }}>
              {priceText}
            </div>
            <div style={{ display: "flex", fontSize: "22px", color: "#B8AEA0" }}>
              {supplierText}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              backgroundColor: "#FAF7F2",
              color: "#141312",
              fontSize: "22px",
              fontWeight: 700,
              padding: "14px 26px",
              borderRadius: "14px",
            }}
          >
            Compare &amp; Book -&gt;
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
