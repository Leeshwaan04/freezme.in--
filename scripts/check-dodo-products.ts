/**
 * Checks that the Dodo products Freezme uses will charge exactly the price the site shows.
 *
 *   npx tsx scripts/check-dodo-products.ts          -> read-only report (changes nothing)
 *   npx tsx scripts/check-dodo-products.ts --fix    -> sets Passport Pro's price to tax-inclusive (GST inside ₹299)
 *
 * Reads DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_ENV, DODO_PRODUCT_PASSPORT_PRO and
 * DODO_PRODUCT_BOOKING_UNIT from the environment or .env (e.g. after `vercel env pull`).
 *
 * Bookings no longer charge the booking-unit product directly: each booking gets its own
 * tax-inclusive product, and only the unit product's tax category and brand are copied.
 */
try {
  process.loadEnvFile(".env");
} catch {
  // environment may already be set
}

const FIX = process.argv.includes("--fix");
const PASSPORT_PRO_PAISE = 29900;
const base = process.env.DODO_PAYMENTS_ENV === "test" ? "https://test.dodopayments.com" : "https://live.dodopayments.com";
const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();

type Price = { type?: string; price: number; currency: string; tax_inclusive?: boolean | null; pay_what_you_want?: boolean } & Record<string, unknown>;
type Product = { product_id: string; name?: string; tax_category: string; brand_id?: string | null; price: Price };

async function dodo(path: string, init: RequestInit = {}): Promise<Product> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${res.status}: ${text}`);
  return JSON.parse(text) as Product;
}

function describe(p: Product) {
  const price = p.price;
  return `"${p.name ?? "?"}" | ${(price.price / 100).toLocaleString("en-IN")} ${price.currency} | tax_inclusive=${price.tax_inclusive} | pay_what_you_want=${Boolean(price.pay_what_you_want)} | tax_category=${p.tax_category}`;
}

async function main() {
  const passportId = process.env.DODO_PRODUCT_PASSPORT_PRO?.trim();
  const unitId = process.env.DODO_PRODUCT_BOOKING_UNIT?.trim();
  if (!apiKey || !passportId || !unitId) {
    throw new Error("Set DODO_PAYMENTS_API_KEY, DODO_PRODUCT_PASSPORT_PRO and DODO_PRODUCT_BOOKING_UNIT first.");
  }
  console.log(`Dodo environment: ${base}`);
  console.log(FIX ? "MODE: FIX (will update Passport Pro if needed)\n" : "MODE: READ-ONLY (no changes)\n");

  const unit = await dodo(`/products/${encodeURIComponent(unitId)}`);
  console.log(`Booking template (DODO_PRODUCT_BOOKING_UNIT): ${describe(unit)}`);
  console.log(`  Each booking product copies tax_category "${unit.tax_category}"${unit.brand_id ? ` and brand ${unit.brand_id}` : ""}, and is always INR + tax-inclusive.`);

  const pro = await dodo(`/products/${encodeURIComponent(passportId)}`);
  console.log(`\nPassport Pro (DODO_PRODUCT_PASSPORT_PRO): ${describe(pro)}`);
  const problems: string[] = [];
  if (pro.price.currency !== "INR") problems.push(`currency is ${pro.price.currency}, expected INR`);
  if (pro.price.price !== PASSPORT_PRO_PAISE) problems.push(`price is ₹${pro.price.price / 100}, the site shows ₹299`);
  if (pro.price.pay_what_you_want) problems.push("pay_what_you_want is on");
  if (pro.price.tax_inclusive !== true) problems.push("not tax-inclusive: GST is added on top of ₹299");

  if (!problems.length) {
    console.log("  OK: customers pay exactly ₹299, GST included.");
    return;
  }
  console.log(`  PROBLEMS: ${problems.join("; ")}`);
  console.log("  Until fixed, Freezme refuses to open Passport Pro checkout rather than charge a different amount.");

  const fixable = pro.price.currency === "INR" && pro.price.price === PASSPORT_PRO_PAISE && !pro.price.pay_what_you_want;
  if (!FIX) {
    console.log(fixable ? "\nRe-run with --fix to set it tax-inclusive." : "\nCurrency/price/pay-what-you-want need changing in the Dodo dashboard; --fix only sets tax-inclusive.");
    return;
  }
  if (!fixable) {
    console.log("\nNot changed: --fix only sets tax-inclusive on an INR ₹299 fixed-price product. Fix the rest in the Dodo dashboard.");
    process.exitCode = 1;
    return;
  }
  // Dodo's price is a discriminated union: send the whole object, changing only tax_inclusive
  const updated = await dodo(`/products/${encodeURIComponent(passportId)}`, {
    method: "PATCH",
    body: JSON.stringify({ price: { ...pro.price, type: pro.price.type ?? "one_time_price", tax_inclusive: true } }),
  }).catch(async (err) => {
    console.log(`Update failed: ${err instanceof Error ? err.message : err}`);
    return dodo(`/products/${encodeURIComponent(passportId)}`);
  });
  const after = updated?.price ? updated : await dodo(`/products/${encodeURIComponent(passportId)}`);
  console.log(`\nAfter: ${describe(after)}`);
  if (after.price.tax_inclusive !== true) {
    console.log("The update did not take effect. Set 'Tax inclusive' on the product in the Dodo dashboard.");
    process.exitCode = 1;
  } else {
    console.log("Fixed. Only purchases from now on use the new setting.");
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});

export {};
