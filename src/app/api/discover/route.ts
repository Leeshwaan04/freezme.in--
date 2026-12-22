import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { discoverExperiences } from "@/lib/search/discovery";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const user = await getCurrentUser();

    const q = searchParams.get("q") ?? undefined;
    const category = searchParams.get("category") ?? undefined;
    const mood = searchParams.get("mood") ?? undefined;
    const neighborhood = searchParams.get("neighborhood") ?? undefined;
    const maxBudgetRaw = searchParams.get("maxBudget");
    const partySizeRaw = searchParams.get("partySize");
    const radiusRaw = searchParams.get("radiusKm");

    const maxBudgetInr = maxBudgetRaw ? Number(maxBudgetRaw) : undefined;
    const partySize = partySizeRaw ? Number(partySizeRaw) : undefined;
    const radiusKm = radiusRaw ? Number(radiusRaw) : undefined;

    const result = await discoverExperiences({
      q,
      category,
      mood,
      neighborhood,
      maxBudgetInr: Number.isFinite(maxBudgetInr) ? maxBudgetInr : undefined,
      partySize: Number.isFinite(partySize) ? partySize : undefined,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : undefined,
      userId: user?.id,
      source: "SEARCH_BAR",
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Discover failed:", error);
    return NextResponse.json({ error: "Failed to query unified discovery engine." }, { status: 500 });
  }
}
