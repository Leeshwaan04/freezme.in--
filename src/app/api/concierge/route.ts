import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { generateConciergeItinerary } from "@/lib/ai/concierge";
import { recordAnalyticsEvent } from "@/lib/analytics/track";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const conciergeSchema = z.object({
  prompt: z.string().min(3).max(400),
  partySize: z.number().int().min(1).max(12).optional(),
  budgetInr: z.number().int().min(500).max(100000).optional(),
  mood: z.string().optional(),
});

export async function GET() {
  try {
    // Curated plans only; generated plans contain visitors' own words and stay private
    const itineraries = await prisma.itinerary.findMany({
      where: { slug: { not: null } },
      include: {
        stops: {
          include: { experience: true, slot: true },
          orderBy: { stepOrder: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 6,
    });
    return NextResponse.json({ itineraries });
  } catch (error) {
    console.error("Failed to load itineraries:", error);
    return NextResponse.json({ error: "Failed to load itineraries." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "concierge", limit: 25, windowMs: 5 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = conciergeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a clearer experience request.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const itinerary = await generateConciergeItinerary({
      ...parsed.data,
      userId: user?.id,
    });

    void recordAnalyticsEvent({
      eventName: "CONCIERGE_GENERATED",
      path: "/api/concierge",
      userId: user?.id,
      meta: {
        partySize: itinerary.partySize,
        budgetInr: itinerary.budgetInr,
        mood: itinerary.mood ?? "mixed",
      },
    });

    return NextResponse.json({
      itinerary,
      llmConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    });
  } catch (error) {
    console.error("Concierge generation failed:", error);
    return NextResponse.json({ error: "Failed to generate itinerary." }, { status: 500 });
  }
}
