import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { seatViewsForUser, toProfileView } from "@/lib/crews/server";
import type { CrewMeResponse } from "@/lib/crews/types";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in.", code: "AUTH_REQUIRED" }, { status: 401 });
    }
    const [profile, seats] = await Promise.all([
      prisma.crewProfile.findUnique({ where: { userId: user.id } }),
      seatViewsForUser(user.id),
    ]);
    const body: CrewMeResponse = { profile: profile ? toProfileView(profile) : null, seats };
    return NextResponse.json(body);
  } catch (error) {
    console.error("Crew me failed:", error);
    return NextResponse.json({ error: "Couldn't load your crew right now." }, { status: 500 });
  }
}
