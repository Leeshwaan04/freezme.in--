import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { cancelAndRefundBooking } from "@/lib/bookings/orchestrator";

const cancelSchema = z.object({
  reason: z.string().min(2).max(240).default("Change of weekend plans"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = cancelSchema.safeParse(body);

    const booking = await cancelAndRefundBooking({
      bookingId: id,
      userId: user.id,
      reason: parsed.success ? parsed.data.reason : "User requested cancellation",
    });

    return NextResponse.json({ booking });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to cancel booking.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
