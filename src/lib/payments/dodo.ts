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

export class DodoApiError extends Error {
  constructor(message: string, readonly status: number, readonly body: string) {
    super(message);
    this.name = "DodoApiError";
  }
}

/** Thrown when a Dodo product would charge something other than the price Freezme shows. */
export class DodoPricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DodoPricingError";
  }
}

export interface DodoOneTimePrice {
  type: "one_time_price";
  /** Smallest currency unit: paise for INR */
  price: number;
  currency: string;
  tax_inclusive?: boolean | null;
  pay_what_you_want?: boolean;
  purchasing_power_parity?: boolean;
}

export interface DodoProduct {
  product_id: string;
  name?: string | null;
  tax_category: string;
  brand_id?: string | null;
  price: DodoOneTimePrice | { type: string; [key: string]: unknown };
}

const productCache = new Map<string, { product: DodoProduct; fetchedAt: number }>();
const PRODUCT_CACHE_MS = 10 * 60 * 1000;

export async function getDodoProduct(productId: string, opts: { fresh?: boolean } = {}): Promise<DodoProduct> {
  const cached = productCache.get(productId);
  if (!opts.fresh && cached && Date.now() - cached.fetchedAt < PRODUCT_CACHE_MS) return cached.product;
  const res = await fetch(`${getDodoBaseUrl()}/products/${encodeURIComponent(productId)}`, {
    method: "GET",
    headers: getDodoHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new DodoApiError(`Failed to load Dodo product ${productId} (${res.status}): ${text}`, res.status, text);
  }
  const product = (await res.json()) as DodoProduct;
  productCache.set(productId, { product, fetchedAt: Date.now() });
  return product;
}

export function clearDodoProductCache() {
  productCache.clear();
}

/**
 * The customer must pay exactly the rupee price Freezme shows. That needs an INR one-time
 * price marked tax-inclusive (otherwise Dodo adds GST on top), and, when given, the exact amount.
 */
export function assertShowsTruePrice(product: DodoProduct, expectedPaise?: number): DodoOneTimePrice {
  const price = product.price as DodoOneTimePrice;
  const problems: string[] = [];
  if (price.type && price.type !== "one_time_price") problems.push(`price type is ${price.type}, expected one_time_price`);
  if (price.currency !== "INR") problems.push(`currency is ${price.currency}, expected INR`);
  if (price.tax_inclusive !== true) problems.push("tax_inclusive is not true, so GST would be added on top");
  if (price.pay_what_you_want) problems.push("pay_what_you_want is on, so the customer could change the amount");
  if (expectedPaise !== undefined && price.price !== expectedPaise) {
    problems.push(`price is ${price.price} paise, expected ${expectedPaise}`);
  }
  if (problems.length) {
    throw new DodoPricingError(`Dodo product ${product.product_id} would not charge the shown price: ${problems.join("; ")}.`);
  }
  return price;
}

/**
 * Creates a one-off product for a single booking, so the Dodo checkout shows one clear line
 * ("The Habitat Saturday Comedy Showcase · Sat 8 PM · 2 seats — ₹998") at the exact price,
 * tax-inclusive. Tax category and brand are copied from the configured template product, so
 * that classification stays a decision made in the Dodo dashboard, not in code.
 */
export async function createDodoBookingProduct(params: {
  name: string;
  description: string;
  amountPaise: number;
  template: DodoProduct;
  metadata: Record<string, string>;
}): Promise<DodoProduct> {
  const body: Record<string, unknown> = {
    name: params.name.slice(0, 100),
    description: params.description.slice(0, 1000),
    tax_category: params.template.tax_category,
    price: {
      type: "one_time_price",
      price: params.amountPaise,
      currency: "INR",
      tax_inclusive: true,
      pay_what_you_want: false,
      purchasing_power_parity: false,
    },
    metadata: params.metadata,
  };
  if (params.template.brand_id) body.brand_id = params.template.brand_id;

  const res = await fetch(`${getDodoBaseUrl()}/products`, {
    method: "POST",
    headers: getDodoHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new DodoApiError(`Dodo product creation failed (${res.status}): ${text}`, res.status, text);
  }
  const product = (await res.json()) as DodoProduct;
  if (!product.product_id) throw new Error("Dodo Payments did not return a product_id.");
  // Trust but verify: refuse to sell it if Dodo stored anything other than what we asked for
  assertShowsTruePrice(product, params.amountPaise);
  return product;
}

/** Archives a product so it can no longer be bought. Already-archived products are fine. */
export async function archiveDodoProduct(productId: string): Promise<void> {
  const res = await fetch(`${getDodoBaseUrl()}/products/${encodeURIComponent(productId)}`, {
    method: "DELETE",
    headers: getDodoHeaders(),
  });
  if (!res.ok && res.status !== 410 && res.status !== 404) {
    const text = await res.text().catch(() => "");
    throw new DodoApiError(`Failed to archive Dodo product ${productId} (${res.status}): ${text}`, res.status, text);
  }
}

export interface DodoCheckoutSessionResult {
  sessionId: string;
  checkoutUrl: string;
}

export async function createDodoCheckoutSession(params: {
  customerName: string;
  customerEmail: string;
  returnUrl: string;
  metadata: Record<string, string>;
  /** Close the checkout after this many minutes (Dodo allows 15 to 1440; its default is 24 hours). */
  sessionExpiresInMinutes?: number;
} & (
  | { productId: string; quantity: number; items?: undefined }
  /** Several lines in one payment, e.g. every stop of a plan */
  | { items: Array<{ productId: string; quantity: number }>; productId?: undefined; quantity?: undefined }
)): Promise<DodoCheckoutSessionResult> {
  const lines = params.items ?? [{ productId: params.productId, quantity: params.quantity }];
  if (lines.length === 0) throw new Error("A Dodo checkout needs at least one product.");
  const res = await fetch(`${getDodoBaseUrl()}/checkouts`, {
    method: "POST",
    headers: getDodoHeaders(),
    body: JSON.stringify({
      product_cart: lines.map((line) => ({
        product_id: line.productId,
        quantity: Math.max(1, Math.round(line.quantity)),
      })),
      customer: {
        email: params.customerEmail,
        name: params.customerName,
      },
      // Prices are set in rupees; keep the charge in rupees even if adaptive currency is on
      billing_currency: "INR",
      return_url: params.returnUrl,
      metadata: params.metadata,
      ...(params.sessionExpiresInMinutes
        ? { session_expires_in_minutes: Math.min(1440, Math.max(15, Math.round(params.sessionExpiresInMinutes))) }
        : {}),
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown Dodo Payments error");
    throw new DodoApiError(`Dodo checkout creation failed (${res.status}): ${text}`, res.status, text);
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
  /** Charged to the customer including tax, in paise for INR */
  total_amount: number;
  /** Tax portion of total_amount, in paise (null when not computed) */
  tax?: number | null;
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

export interface DodoRefundResult {
  refund_id: string;
  payment_id: string;
  /** "succeeded", "failed", "pending" or "review" */
  status: string;
  amount?: number | null;
}

/** Refunds a payment in full (no items: the whole payment). Refunds may settle later; watch refund.* webhooks. */
export async function createDodoRefund(params: { paymentId: string; reason: string }): Promise<DodoRefundResult> {
  const res = await fetch(`${getDodoBaseUrl()}/refunds`, {
    method: "POST",
    headers: getDodoHeaders(),
    body: JSON.stringify({ payment_id: params.paymentId, reason: params.reason.slice(0, 3000) }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new DodoApiError(`Dodo refund failed for ${params.paymentId} (${res.status}): ${text}`, res.status, text);
  }
  const data = (await res.json()) as DodoRefundResult;
  if (!data.refund_id) throw new Error("Dodo Payments did not return a refund_id.");
  return data;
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
