import { ImageResponse } from "next/og";
import { getMumbaiGuide } from "@/lib/seo/mumbai-guides";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function MumbaiGuideOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getMumbaiGuide(slug);

  const eyebrow = (guide?.eyebrow || "FREEZME MUMBAI GUIDE").replace(/·|₹/g, (m) =>
    m === "₹" ? "Rs." : "|"
  );
  const titleText = (guide?.h1 || "Curated Mumbai Experiences").replace(/₹/g, "Rs.");
  const descText = (
    guide?.metaDescription ||
    "Discover, compare live supplier fees, join Open Tables & book Mumbai outings."
  ).replace(/₹/g, "Rs.");

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#1A2130",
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
            {eyebrow}
          </div>
          <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#F4D08A" }}>
            FREEZME.IN
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "50px",
              fontWeight: 800,
              lineHeight: 1.1,
              color: "#FFFFFF",
              maxWidth: "1020px",
            }}
          >
            {titleText}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "24px",
              color: "#D9CEBE",
              lineHeight: 1.35,
              maxWidth: "960px",
            }}
          >
            {descText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #2D374B",
            paddingTop: "26px",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", fontSize: "22px", color: "#A9B4C7" }}>
            AI Experience Concierge | Live Supplier Comparison | Zero Hidden Fees
          </div>
          <div
            style={{
              display: "flex",
              backgroundColor: "#FAF7F2",
              color: "#141312",
              fontSize: "22px",
              fontWeight: 700,
              padding: "12px 24px",
              borderRadius: "12px",
            }}
          >
            Explore Guide -&gt;
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
