import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getPaymentGatewayMode } from "@/lib/security/mode";
import { verifiedPartnerWhere } from "@/lib/partners/verified";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [catalogCount, liveSlotCount, openTableCount] = await Promise.all([
      prisma.experienceCatalog.count(),
      prisma.liveInventorySlot.count({
        where: { expiresAt: { gt: new Date() }, startsAt: { gt: new Date() }, partner: verifiedPartnerWhere },
      }),
      prisma.groupPlan.count({ where: { isOpenMeetup: true } }),
    ]);

    const paymentGateway = getPaymentGatewayMode();

    return NextResponse.json({
      status: "ok",
      database: "connected",
      llmProvider: process.env.GEMINI_API_KEY
        ? "gemini-live"
        : process.env.OPENAI_API_KEY
          ? "openai-live"
          : "experience-graph-local",
      paymentGateway,
      counts: { catalogCount, liveSlotCount, openTableCount },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      { status: "error", database: "unreachable" },
      { status: 500 }
    );
  }
}
