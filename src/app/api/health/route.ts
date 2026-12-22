import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isRazorpayLiveConfigured } from "@/lib/payments/razorpay";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [catalogCount, liveSlotCount, openTableCount] = await Promise.all([
      prisma.experienceCatalog.count(),
      prisma.liveInventorySlot.count({ where: { expiresAt: { gt: new Date() } } }),
      prisma.groupPlan.count({ where: { isOpenMeetup: true } }),
    ]);

    return NextResponse.json({
      status: "ok",
      database: "connected",
      llmProvider: process.env.GEMINI_API_KEY
        ? "gemini-live"
        : process.env.OPENAI_API_KEY
          ? "openai-live"
          : "experience-graph-local",
      paymentGateway: isRazorpayLiveConfigured() ? "razorpay-live" : "sandbox-sim",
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
