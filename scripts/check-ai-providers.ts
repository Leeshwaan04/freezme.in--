/**
 * Checks that the concierge's AI keys work, without printing them.
 *
 *   npx tsx scripts/check-ai-providers.ts             -> looks up the model each key needs (spends no tokens)
 *   npx tsx scripts/check-ai-providers.ts --generate  -> also asks each model for one tiny reply,
 *                                                        which catches billing and quota problems (a few tokens)
 *
 * Reads GEMINI_API_KEY, OPENAI_API_KEY and FREEZME_LLM_PROVIDER from the environment or .env
 * (e.g. after `vercel env pull .env.production.local` and pointing this at it with
 * `node --env-file=.env.production.local`). Prints HTTP status codes and provider error codes only.
 */
try {
  process.loadEnvFile(".env");
} catch {
  // environment may already be set
}

const GENERATE = process.argv.includes("--generate");
const TIMEOUT_MS = 15_000;

type Check = { provider: string; step: string; ok: boolean; detail: string };

async function errorCode(res: Response) {
  try {
    const body = (await res.json()) as { error?: { status?: string; code?: string | number; type?: string } };
    return String(body?.error?.status ?? body?.error?.code ?? body?.error?.type ?? "");
  } catch {
    return "";
  }
}

async function call(provider: string, step: string, url: string, init: RequestInit): Promise<Check> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return { provider, step, ok: true, detail: `HTTP ${res.status}` };
    const code = await errorCode(res);
    return { provider, step, ok: false, detail: `HTTP ${res.status}${code ? ` ${code}` : ""}` };
  } catch (error) {
    const name = error instanceof Error ? error.name : "error";
    return { provider, step, ok: false, detail: name === "TimeoutError" ? `no answer in ${TIMEOUT_MS / 1000}s` : name };
  }
}

async function checkGemini(key: string): Promise<Check[]> {
  const headers = { "Content-Type": "application/json", "x-goog-api-key": key };
  const model = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash";
  const checks = [await call("gemini", "model lookup", model, { headers })];
  if (GENERATE && checks[0].ok) {
    checks.push(
      await call("gemini", "tiny reply", `${model}:generateContent`, {
        method: "POST",
        headers,
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with the word ok." }] }] }),
      }),
    );
  }
  return checks;
}

async function checkOpenAi(key: string): Promise<Check[]> {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  const checks = [await call("openai", "model lookup", "https://api.openai.com/v1/models/gpt-4o-mini", { headers })];
  if (GENERATE && checks[0].ok) {
    checks.push(
      await call("openai", "tiny reply", "https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers,
        body: JSON.stringify({ model: "gpt-4o-mini", max_tokens: 3, messages: [{ role: "user", content: "Reply with the word ok." }] }),
      }),
    );
  }
  return checks;
}

async function main() {
  const preference = process.env.FREEZME_LLM_PROVIDER ?? "auto";
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const openai = process.env.OPENAI_API_KEY?.trim();

  console.log(`FREEZME_LLM_PROVIDER=${preference}`);
  if (preference === "local") {
    console.log("Model calls are switched off, so every plan comes from the built-in planner.");
  }

  const results: Check[] = [];
  if (gemini) results.push(...(await checkGemini(gemini)));
  else console.log("gemini: no GEMINI_API_KEY set");
  if (openai) results.push(...(await checkOpenAi(openai)));
  else console.log("openai: no OPENAI_API_KEY set");

  for (const r of results) console.log(`${r.provider}: ${r.step} ${r.ok ? "OK" : "FAILED"} (${r.detail})`);

  const working = new Set(results.filter((r) => r.ok).map((r) => r.provider));
  const broken = new Set(results.filter((r) => !r.ok).map((r) => r.provider));
  for (const provider of broken) working.delete(provider);

  if (preference !== "local" && working.size === 0) {
    console.log("\nNo provider works: every plan will come from the built-in planner.");
    process.exitCode = 1;
  } else if (broken.size > 0) {
    console.log(`\nNot working: ${[...broken].join(", ")}. Plans will use ${[...working].join(", ") || "the built-in planner"}.`);
    process.exitCode = 1;
  } else if (preference !== "local") {
    console.log(`\nWorking: ${[...working].join(", ")}.${GENERATE ? "" : " Add --generate to also check billing and quota."}`);
  }
}

void main();

export {};
