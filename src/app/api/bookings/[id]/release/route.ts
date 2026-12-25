import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { releaseHoldForUser } from "@/lib/bookings/holds";

/** Customer abandons checkout: free their unpaid hold right away. Paid bookings are final and can't be released. */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const released = await releaseHoldForUser(id, user.id);
  return NextResponse.json({ released });
}
