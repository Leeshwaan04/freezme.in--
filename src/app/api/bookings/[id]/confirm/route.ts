import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { confirmBookingPayment } from "@/lib/bookings/orchestrator";

const confirmSchema = z.object({
  gateway: z.enum(["DODO_LIVE", "RAZORPAY_LIVE", "RAZORPAY_SIM", "CASHFREE_SIM"]).optional(),
  razorpayOrderId: z.string().optional(),
  razorpayPaymentId: z.string().optional(),
  razorpaySignature: z.string().optional(),
  dodoSessionId: z.string().optional(),
  dodoPaymentId: z.string().optional(),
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
    const parsed = confirmSchema.safeParse(body);

    const result = await confirmBookingPayment({
      bookingId: id,
      userId: user.id,
      ...(parsed.success ? parsed.data : {}),
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to confirm booking.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
