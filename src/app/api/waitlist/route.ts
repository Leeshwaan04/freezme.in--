import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";

const waitlistSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  preferredNeighborhood: z.string().max(60).optional(),
  primaryMood: z.string().max(60).optional(),
});

export async function POST(req: Request) {
  try {
    const rl = checkRateLimit({ req, routeKey: "waitlist", limit: 15, windowMs: 15 * 60 * 1000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await req.json();
    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid name and email." }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const lead = await prisma.earlyAccessLead.upsert({
      where: { email },
      update: {
        name: parsed.data.name.trim(),
        preferredNeighborhood: parsed.data.preferredNeighborhood ?? "Bandra West",
        primaryMood: parsed.data.primaryMood ?? "date-night",
      },
      create: {
        email,
        name: parsed.data.name.trim(),
        preferredNeighborhood: parsed.data.preferredNeighborhood ?? "Bandra West",
        primaryMood: parsed.data.primaryMood ?? "date-night",
      },
    });

    const totalLeads = await prisma.earlyAccessLead.count();
    return NextResponse.json({ lead, totalLeads }, { status: 201 });
  } catch (error) {
    console.error("Waitlist failed:", error);
    return NextResponse.json({ error: "Failed to register early access." }, { status: 500 });
  }
}
