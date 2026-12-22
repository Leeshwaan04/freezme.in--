import crypto from "crypto";

export function isDodoLiveConfigured(): boolean {
  return Boolean(
    process.env.DODO_PAYMENTS_API_KEY?.trim() &&
      process.env.DODO_PRODUCT_BOOKING_UNIT?.trim() &&
      process.env.DODO_PRODUCT_PASSPORT_PRO?.trim()
  );
}

export function getDodoBaseUrl(): string {
  return process.env.DODO_PAYMENTS_ENV === "test"
    ? "https://test.dodopayments.com"
    : "https://live.dodopayments.com";
}

function getDodoHeaders(): Record<string, string> {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DODO_PAYMENTS_API_KEY is not configured.");
  }
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "Freezme-ExperienceOS/1.0",
  };
}

export interface DodoCheckoutSessionResult {
  sessionId: string;
  checkoutUrl: string;
}

export async function createDodoCheckoutSession(params: {
  productId: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  returnUrl: string;
  metadata: Record<string, string>;
}): Promise<DodoCheckoutSessionResult> {
  const res = await fetch(`${getDodoBaseUrl()}/checkouts`, {
    method: "POST",
    headers: getDodoHeaders(),
    body: JSON.stringify({
      product_cart: [
        {
          product_id: params.productId,
          quantity: Math.max(1, Math.round(params.quantity)),
        },
      ],
      customer: {
        email: params.customerEmail,
        name: params.customerName,
      },
      return_url: params.returnUrl,
      metadata: params.metadata,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown Dodo Payments error");
    throw new Error(`Dodo checkout creation failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { session_id: string; checkout_url: string };
  if (!data.session_id || !data.checkout_url) {
    throw new Error("Dodo Payments did not return a checkout_url.");
  }

  return {
    sessionId: data.session_id,
    checkoutUrl: data.checkout_url,
  };
}

export interface DodoCheckoutSessionDetails {
  id: string;
  payment_id: string | null;
  payment_status: string | null;
  customer_email?: string | null;
  customer_name?: string | null;
}

export async function getDodoCheckoutSession(
  sessionId: string
): Promise<DodoCheckoutSessionDetails> {
  const res = await fetch(
    `${getDodoBaseUrl()}/checkouts/${encodeURIComponent(sessionId)}`,
    {
      method: "GET",
      headers: getDodoHeaders(),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Failed to fetch Dodo checkout session (${res.status}): ${text}`);
  }
  return (await res.json()) as DodoCheckoutSessionDetails;
}

export interface DodoPaymentRecord {
  payment_id: string;
  status: string;
  total_amount: number;
  currency: string;
  payment_method?: string | null;
  metadata?: Record<string, string>;
  customer?: {
    email?: string;
    name?: string;
  };
}

export async function getDodoPayment(paymentId: string): Promise<DodoPaymentRecord> {
  const res = await fetch(
    `${getDodoBaseUrl()}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: getDodoHeaders(),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Failed to verify Dodo payment (${res.status}): ${text}`);
  }
  return (await res.json()) as DodoPaymentRecord;
}

/**
 * Verifies Standard Webhooks signatures sent by Dodo Payments
 * using HMAC-SHA256 over `${webhookId}.${webhookTimestamp}.${rawBody}`.
 */
export function verifyDodoWebhookSignature(params: {
  rawBody: string;
  webhookId: string | null;
  webhookTimestamp: string | null;
  webhookSignature: string | null;
  secretOverride?: string;
}): boolean {
  const rawSecret = (
    params.secretOverride ?? process.env.DODO_PAYMENTS_WEBHOOK_SECRET
  )?.trim();
  if (
    !rawSecret ||
    !params.webhookId ||
    !params.webhookTimestamp ||
    !params.webhookSignature
  ) {
    return false;
  }

  const tsNum = Number(params.webhookTimestamp);
  if (!Number.isFinite(tsNum)) return false;
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNum);
  if (ageSeconds > 300) return false;

  const base64Key = rawSecret.startsWith("whsec_") ? rawSecret.slice(6) : rawSecret;
  const keyBytes = Buffer.from(base64Key, "base64");
  const signedPayload = `${params.webhookId}.${params.webhookTimestamp}.${params.rawBody}`;
  const expectedSig = crypto
    .createHmac("sha256", keyBytes)
    .update(signedPayload, "utf8")
    .digest();

  const candidateTokens = params.webhookSignature.split(" ").filter(Boolean);
  for (const token of candidateTokens) {
    const [version, sigB64] = token.split(",");
    if (version !== "v1" || !sigB64) continue;
    const providedBuf = Buffer.from(sigB64, "base64");
    if (
      providedBuf.length === expectedSig.length &&
      crypto.timingSafeEqual(providedBuf, expectedSig)
    ) {
      return true;
    }
  }

  return false;
}
