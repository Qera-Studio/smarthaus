/*
 * ## The console is clean, or the test fails
 *
 * Anyone who opens the console on smarthaus.ae should see nothing (Shivanshu,
 * 2026-11-21). So every test fails on any console line, of any level, or any
 * uncaught page error, but for the few below, each there for a reason that is
 * not this site's code doing something wrong. A test that provokes a line on
 * purpose names it with
 *   test.use({ consoleAllow: [/the line/] });
 * matched against the line as a failure prints it, its text and then its
 * address in brackets. Contexts a test creates itself are not watched.
 */
export type ConsoleLine = { text: string; url: string };

/** A line as a failure prints it, and as a test's own allowance reads it. */
export const said = ({ text, url }: ConsoleLine) => `${text} (${url || "no url"})`;

/** The file a "preloaded but not used" warning names, if it is one. */
const preloaded = (text: string) =>
  text.match(/^The resource (\S+) was preloaded using link preload but not used/)?.[1];
/** A file by its path and query, so one optimised picture is not another. */
export const file = (url: string, base = "http://localhost/") =>
  URL.canParse(url, base) ? `${new URL(url, base).pathname}${new URL(url, base).search}` : "";

/**
 * The files a document's server HTML preloads, by path and query: what its
 * own head asks for, before React adds anything for a page fetched ahead.
 */
export function ownPreloads(html: string): Set<string> {
  const own = new Set<string>();
  for (const [tag] of html.matchAll(/<link\b[^>]*\brel="preload"[^>]*>/gi)) {
    const attr = (name: string) =>
      tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1]?.replaceAll("&amp;", "&");
    const href = attr("href");
    if (href) own.add(file(href));
    for (const candidate of attr("imageSrcSet")?.split(",") ?? []) {
      const [url] = candidate.trim().split(/\s+/);
      if (url) own.add(file(url));
    }
  }
  return own;
}

/** A page's own preload, its path matching, that the page fetched again rather than took. */
const fetchedAgain =
  (path: RegExp) =>
  ({ text }: ConsoleLine, own: ReadonlySet<string>, twice: ReadonlySet<string>) => {
    const url = preloaded(text);
    if (url === undefined) return false;
    const at = file(url);
    return path.test(at) && own.has(at) && twice.has(at);
  };

export const EXPECTED_CONSOLE: readonly {
  why: string;
  /**
   * `own` is ownPreloads of the page the line was heard on, and `twice` the
   * files that page fetched more than once, by path and query.
   */
  matches: (line: ConsoleLine, own: ReadonlySet<string>, twice: ReadonlySet<string>) => boolean;
}[] = [
  {
    // WebKit says this on every reload of a page that sets COOP without
    // COEP require-corp (probed 2026-12-12: none on a first load, none
    // without COOP). COOP stays (Security System §8), require-corp would
    // block the analytics tags, and COEP credentialless, dropped that day,
    // drew a notice of its own in its place.
    why: "WebKit noting on a reload that the page is not cross-origin isolated",
    matches: ({ text }) =>
      /^This document is not cross-origin isolated because the Cross-Origin-Embedder-Policy header is missing/.test(
        text,
      ),
  },
  {
    // Headless Chromium paints the glass in software and warns as it reads
    // it back; nothing in src/ calls readPixels (2.1.0, section 9).
    why: "headless Chromium's GPU stall",
    matches: ({ text }) => /GPU stall due to ReadPixels/.test(text),
  },
  {
    // A link on screen makes Next fetch its page ahead, and React puts that
    // page's stylesheets, font and first-screen pictures into this page's
    // head; unused here, each draws a warning a few seconds after load.
    // Kept for every link but the logo, which prefetches only on intent
    // (2026-12-12), so a page opens at once. Told from this page's own preloads, which
    // still fail, by its server HTML, since WebKit names no page.
    why: "the files of a page Next fetched ahead",
    matches: ({ text }, own) => {
      const url = preloaded(text);
      return url !== undefined && !own.has(file(url));
    },
  },
  {
    // WebKit loads a stylesheet's fonts without CORS and the preloads with
    // it, and takes a preload only once it has landed. So when the stylesheet
    // comes from the cache and the font does not, as on a switch of language,
    // it fetches the font again, and the preload goes unused (found
    // 2026-12-23, probed in WebKit and Chromium). The preloads stay: without
    // them /ar shifts by 0.127 on a first visit. Accepted by Shivanshu
    // (docs/launch-gate/accepted-risks.md). Only a page's own font that it
    // did fetch twice, and the fixture hears `twice` in WebKit alone; any
    // other unused preload still fails.
    why: "WebKit fetching a page's own font again past its preload",
    matches: fetchedAgain(/^\/fonts\/[\w.-]+\.woff2$/),
  },
  {
    // The same in WebKit with a script (checklist 267, CI on 2026-12-24): /ar
    // after /, its preload of the chat box's chunk, which next/dynamic puts in
    // the HTML for the box to hydrate with, came from the memory cache of /,
    // and at hydration WebKit fetched the chunk again instead of taking it.
    // The chunk was used, fetched twice; not seen in 40 local runs in five
    // orders, so CI's timing. Only a page's own chunk that it did fetch twice,
    // heard in WebKit alone; a chunk preloaded and never fetched still fails.
    why: "WebKit fetching a page's own chunk again past its preload",
    matches: fetchedAgain(/^\/_next\/static\/chunks\/[\w-]+\.js$/),
  },
  {
    // WebKit fails a fetch still in flight when the page navigates away, and
    // Next's prefetch of a linked page does not catch it. The page it is
    // thrown in is already leaving, so its console is gone with it.
    why: "WebKit cancelling Next's prefetch as the page leaves",
    matches: ({ text }) => /\?_rsc=\S+ due to access control checks\.?$/.test(text),
  },
  {
    // Next's image optimiser fetches Sanity's pictures on the server and
    // answers 504 when Sanity's CDN takes more than 7s (seen 2026-12-04, six
    // pictures of one page at once, on a loaded local run). Sanity's speed,
    // not this site's code; any other status from the optimiser still fails.
    why: "Sanity's CDN slower than the image optimiser waits",
    matches: ({ text, url }) =>
      /status of 504 \(Gateway Timeout\)$/.test(text) &&
      /\/_next\/image\?url=https%3A%2F%2Fcdn\.sanity\.io%2F/.test(url),
  },
];

/**
 * Whether a console line, or a page error as `{ text: message, url: "" }`, is
 * one a test may hear: on the list above, a document's own error status
 * (`documents`, the navigations that answered 400 or more, whose status the
 * test asserts), or one the test named. `own` is what the page's server HTML
 * preloads (ownPreloads), and `twice` what the page fetched more than once.
 */
export function expected(
  line: ConsoleLine,
  documents: ReadonlySet<string>,
  allow: readonly RegExp[],
  own: ReadonlySet<string>,
  twice: ReadonlySet<string> = new Set(),
): boolean {
  if (EXPECTED_CONSOLE.some((known) => known.matches(line, own, twice))) return true;
  if (documents.has(line.url) && /^Failed to load resource/.test(line.text)) return true;
  return allow.some((pattern) => pattern.test(said(line)));
}
