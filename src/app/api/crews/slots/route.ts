import { NextResponse } from "next/server";
import { listOpenSlots } from "@/lib/crews/server";
import type { CrewSlotsResponse } from "@/lib/crews/types";

/** Upcoming Saturdays people can still ask a seat for. No personal data. */
export async function GET() {
  try {
    const body: CrewSlotsResponse = { slots: await listOpenSlots() };
    return NextResponse.json(body);
  } catch (error) {
    console.error("Crew slots failed:", error);
    return NextResponse.json({ error: "Couldn't load Saturdays right now." }, { status: 500 });
  }
}
