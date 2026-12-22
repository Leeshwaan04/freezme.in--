import crypto from "crypto";

export function isRazorpayLiveConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  mode: "RAZORPAY_LIVE" | "RAZORPAY_SIM";
  orderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string | null;
}> {
  const amountPaise = Math.max(100, Math.round(params.amountInr * 100));
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    return {
      mode: "RAZORPAY_SIM",
      orderId: `order_sim_${crypto.randomBytes(6).toString("hex")}`,
      amountPaise,
      currency: "INR",
      keyId: null,
    };
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: params.receipt.slice(0, 40),
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown Razorpay error");
    throw new Error(`Razorpay order creation failed (${res.status}): ${text}`);
  }

  const order = (await res.json()) as { id: string; amount: number; currency: "INR" };
  return {
    mode: "RAZORPAY_LIVE",
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    keyId,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) return false;
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(params.signature.trim(), "hex");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
