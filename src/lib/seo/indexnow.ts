export const INDEXNOW_KEY =
  process.env.INDEXNOW_KEY?.trim() || "freezme-mumbai-2026-indexnow-v1";

/**
 * Submits freshly created or updated canonical URLs to IndexNow (Bing, Yandex, etc.).
 * Safe no-op in local/dev/test environments unless production HTTPS URL is configured.
 */
export async function submitUrlsToIndexNow(
  paths: string[]
): Promise<{ submitted: boolean; count: number }> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (
    process.env.NODE_ENV !== "production" ||
    !siteUrl ||
    !siteUrl.startsWith("https://") ||
    paths.length === 0
  ) {
    return { submitted: false, count: 0 };
  }

  const host = new URL(siteUrl).hostname;
  const urlList = paths.map((p) => (p.startsWith("http") ? p : `${siteUrl}${p}`));

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key: INDEXNOW_KEY,
        keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
    });
    return { submitted: res.ok || res.status === 202, count: urlList.length };
  } catch {
    return { submitted: false, count: 0 };
  }
}
