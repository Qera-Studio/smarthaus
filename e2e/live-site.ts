/**
 * What a pass over the live site may send: scripts/live-console.mjs and
 * e2e/live.spec.ts read the real smarthaus.ae, so neither may record a visit
 * or write anything.
 */

/** The calls that would record a visit. */
export const COLLECT =
  /google-analytics\.com\/g\/collect|analytics\.google\.com\/g\/collect|\.clarity\.ms\/collect|\/\/c\.bing\.com\//;

/**
 * What becomes of a request on the live site: an analytics call is answered
 * here, a read goes out, and anything else is refused. A refusal is a finding
 * unless it is the browser's own CSP report, which the console shows anyway.
 */
export function verdict(method: string, url: string): "answer" | "send" | "drop" | "refuse" {
  if (COLLECT.test(url)) return "answer";
  if (method === "GET" || method === "HEAD") return "send";
  return new URL(url).pathname === "/api/csp-report" ? "drop" : "refuse";
}

/** Every page the sitemap lists, both languages, at `base`. */
export function routesFrom(xml: string, base: string): string[] {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>|href="([^"]+)"/g)].map((m) => m[1] ?? m[2]!);
  return [...new Set(urls.map((url) => new URL(new URL(url).pathname, base).href))];
}
