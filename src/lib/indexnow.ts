import { SITE_URL } from "./contact";

/**
 * IndexNow (SEO System, the sitemap section, Premium): tells Bing (behind
 * ChatGPT's and Copilot's search), Yandex and Naver the moment a page changes.
 * Not Google. The key is public by design: served at /<key>.txt from public/,
 * it proves the notice is the owner's. Only our public addresses are sent, from
 * the server, so the CSP is unchanged.
 */
export const INDEXNOW_KEY = "cd9dd6290c36f5a11ddd55b98393f51c";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/**
 * How recent a page's last edit must be to count as the publish that just
 * happened. Generous, since the webhook waits out Content Lake; a page sent
 * twice costs nothing.
 */
export const RECENT_MS = 5 * 60_000;

/**
 * The sitemap's entries (the pages in search, each dated by its last edit)
 * edited since `since`. A site-settings change dates no page: left to the crawl.
 */
export function changedSince(
  entries: readonly { url: string; lastModified?: string | Date }[],
  since: number,
): string[] {
  return entries
    .filter(({ lastModified }) => lastModified && new Date(lastModified).getTime() >= since)
    .map(({ url }) => url);
}

/** How long a notice may take: ten seconds, as the chat's calls to Meta. */
export const INDEXNOW_WAIT_MS = 10_000;

/**
 * Sends the addresses, from production only (a preview shares its dataset).
 * Never throws: a failed notice leaves the page to the crawl, and is logged.
 */
export async function notifyIndexNow(urls: readonly string[]): Promise<void> {
  if (urls.length === 0 || process.env.DEPLOY_ENV !== "production") return;
  try {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE_URL).host,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
        urlList: urls,
      }),
      // An endpoint that hangs ends the notice, rather than holding the
      // revalidation's after() open until the platform stops it.
      signal: AbortSignal.timeout(INDEXNOW_WAIT_MS),
    });
    if (!response.ok)
      console.warn(
        JSON.stringify({ event: "indexnow", status: response.status, urls: urls.length }),
      );
  } catch (error) {
    console.warn(JSON.stringify({ event: "indexnow", error: String(error) }));
  }
}
