import { ImageResponse } from "next/og";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function GroupPlanOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const plan = await prisma.groupPlan
    .findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { participants: true, items: { include: { experience: true } } },
    })
    .catch(() => null);

  const claimed = plan?.participants.reduce((s, p) => s + p.seatsReserved, 0) ?? 1;
  const partySize = plan?.partySize ?? 6;
  const seatsOpen = Math.max(0, partySize - claimed);
  const neighborhood =
    plan?.neighborhood || plan?.items[0]?.experience.neighborhood || "Mumbai";

  const badgeLabel = plan?.isOpenMeetup
    ? "OPEN SOCIAL TABLE | VERIFIED VENUE"
    : "GROUP VOTE ROOM";
  const seatLabel = seatsOpen > 0 ? `${seatsOpen} of ${partySize} seats open` : "Voting Live";
  const metaLine = `${(plan?.targetDateLabel || "This Weekend").replace(/•/g, "|")} | Host: ${
    plan?.creatorName || "Freezme Crew"
  }`;
  const priceLine = `Est. Rs.${(plan?.budgetPerPersonInr ?? 1200).toLocaleString("en-IN")}/pp`;
  const joinedLine = `${claimed} joined so far`;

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
          border: "14px solid #141312",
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
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                display: "flex",
                backgroundColor: "#1B6B4A",
                color: "#FFFFFF",
                fontSize: "20px",
                fontWeight: 700,
                padding: "8px 18px",
                borderRadius: "999px",
              }}
            >
              {badgeLabel}
            </div>
            <div style={{ display: "flex", fontSize: "22px", color: "#5A544C", fontWeight: 600 }}>
              {`${neighborhood}, Mumbai`}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              backgroundColor: "#D94E28",
              color: "#FFFFFF",
              fontSize: "24px",
              fontWeight: 800,
              padding: "10px 22px",
              borderRadius: "12px",
            }}
          >
            {seatLabel}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.08,
              color: "#141312",
              maxWidth: "1040px",
            }}
          >
            {plan?.title || "Mumbai Group Outing"}
          </div>
          <div style={{ display: "flex", fontSize: "26px", color: "#5A544C", fontWeight: 600 }}>
            {metaLine}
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
          <div style={{ display: "flex", alignItems: "baseline", gap: "14px" }}>
            <div style={{ display: "flex", fontSize: "40px", fontWeight: 800, color: "#1B6B4A" }}>
              {priceLine}
            </div>
            <div style={{ display: "flex", fontSize: "22px", color: "#5A544C" }}>
              {joinedLine}
            </div>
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
            Vote or Claim Seat -&gt;
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
