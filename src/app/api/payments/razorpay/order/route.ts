import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createRazorpayOrder } from "@/lib/payments/razorpay";

const orderSchema = z.object({
  purpose: z.enum(["BOOKING", "PASSPORT_PRO"]),
  bookingId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment order request." }, { status: 400 });
    }

    if (parsed.data.purpose === "PASSPORT_PRO") {
      const order = await createRazorpayOrder({
        amountInr: 299,
        receipt: `passport-pro-${user.id.slice(-8)}`,
        notes: { userId: user.id, tier: "PASSPORT_PRO_QUARTERLY" },
      });
      return NextResponse.json({ order, amountInr: 299 });
    }

    if (!parsed.data.bookingId) {
      return NextResponse.json({ error: "bookingId is required." }, { status: 400 });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: parsed.data.bookingId, userId: user.id },
    });
    if (!booking) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    const order = await createRazorpayOrder({
      amountInr: booking.totalPaidInr,
      receipt: booking.freezmeBookingCode,
      notes: { bookingId: booking.id, freezmeBookingCode: booking.freezmeBookingCode },
    });

    await prisma.paymentTransaction.updateMany({
      where: { bookingId: booking.id, status: "PENDING" },
      data: { gatewayOrderId: order.orderId, gateway: order.mode },
    });

    return NextResponse.json({ order, amountInr: booking.totalPaidInr });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initialize payment order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
