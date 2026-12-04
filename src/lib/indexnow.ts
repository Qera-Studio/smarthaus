import { SITE_URL } from "./contact";

/**
 * IndexNow (SEO System, the sitemap section, Premium): tells Bing, Yandex and
 * Naver the moment a page changes, where they would otherwise wait for a
 * crawl. Bing is the index behind ChatGPT's and Copilot's search. It does not
 * reach Google.
 *
 * The key is public by design: the same string is served at /<key>.txt from
 * public/, which is how IndexNow knows the notice comes from the site's owner.
 * Only our public addresses are sent, nothing about any visitor, and from the
 * server, so the CSP is unchanged.
 */
export const INDEXNOW_KEY = "cd9dd6290c36f5a11ddd55b98393f51c";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/**
 * How recent a page's last edit must be to count as the publish that just
 * happened. Generous, since the webhook waits out Content Lake first; a page
 * published a minute before is only sent twice, which costs nothing.
 */
export const RECENT_MS = 5 * 60_000;

/**
 * The sitemap's entries edited since `since`. The sitemap holds the pages in
 * search, exactly, each dated by its last edit, so this is what a publish
 * changed and a search engine may show. A change to the site settings dates
 * no page, and is left to the crawl.
 */
export function changedSince(
  entries: readonly { url: string; lastModified?: string | Date }[],
  since: number,
): string[] {
  return entries
    .filter(({ lastModified }) => lastModified && new Date(lastModified).getTime() >= since)
    .map(({ url }) => url);
}

/**
 * Sends the addresses, from production only: a preview's publish is the same
 * dataset, and one notice for it is enough. Never throws: a notice that fails
 * leaves the page to the crawl, as before IndexNow, and says so in the log.
 */
export async function notifyIndexNow(urls: readonly string[]): Promise<void> {
  if (urls.length === 0 || process.env.VERCEL_ENV !== "production") return;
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
    });
    if (!response.ok)
      console.warn(
        JSON.stringify({ event: "indexnow", status: response.status, urls: urls.length }),
      );
  } catch (error) {
    console.warn(JSON.stringify({ event: "indexnow", error: String(error) }));
  }
}
