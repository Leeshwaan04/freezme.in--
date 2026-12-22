import { ImageResponse } from "next/og";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ItineraryOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const plan = await prisma.itinerary
    .findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { stops: { include: { experience: true }, orderBy: { stepOrder: "asc" } } },
    })
    .catch(() => null);

  const stopsLabel = `${plan?.stops.length ?? 3} Timed Mumbai Stops | ${plan?.partySize ?? 2} Guests`;
  const priceLabel = `Est. Rs.${(plan?.estimatedTotalInr ?? 4400).toLocaleString("en-IN")} Total`;
  const titleText = plan?.title || "Curated Mumbai Weekend Plan";
  const summaryText =
    plan?.summary || "Complete timed Mumbai outing plan within your budget on Freezme.";

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAF7F2",
          color: "#141312",
          padding: "56px 64px",
          border: "14px solid #D94E28",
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
          <div
            style={{
              display: "flex",
              backgroundColor: "#141312",
              color: "#FAF7F2",
              fontSize: "20px",
              fontWeight: 700,
              padding: "8px 18px",
              borderRadius: "999px",
            }}
          >
            FREEZME.IN | COMPLETE ITINERARY
          </div>
          <div style={{ display: "flex", fontSize: "22px", fontWeight: 700, color: "#1B6B4A" }}>
            {stopsLabel}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.08,
              color: "#141312",
              maxWidth: "1020px",
            }}
          >
            {titleText}
          </div>
          <div style={{ display: "flex", fontSize: "24px", color: "#5A544C", lineHeight: 1.35 }}>
            {summaryText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #E5DDD0",
            paddingTop: "26px",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", fontSize: "40px", fontWeight: 800, color: "#D94E28" }}>
            {priceLabel}
          </div>
          <div
            style={{
              display: "flex",
              backgroundColor: "#141312",
              color: "#FAF7F2",
              fontSize: "22px",
              fontWeight: 700,
              padding: "14px 26px",
              borderRadius: "14px",
            }}
          >
            Open Timed Plan -&gt;
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
