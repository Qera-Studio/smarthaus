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
const file = (url: string, base = "http://localhost/") =>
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

export const EXPECTED_CONSOLE: readonly {
  why: string;
  /** `own` is ownPreloads of the page the line was heard on. */
  matches: (line: ConsoleLine, own: ReadonlySet<string>) => boolean;
}[] = [
  {
    // The strict policy is sent report-only beside the enforced one, and
    // each browser logs what it would have blocked: Next's own inline
    // scripts and its pictures' styles. Until "The strict CSP" (2.1.0,
    // section 8) is decided. An enforced violation never says this.
    why: "the strict CSP twin's reports",
    matches: ({ text }) => /policy is report-only|\[Report Only\]/i.test(text),
  },
  {
    // WebKit posts every one of those reports, and the endpoint answers past
    // its rate limit with a 429 (and a malformed one with a 400).
    why: "the report endpoint refusing a report",
    matches: ({ text, url }) => /\/api\/csp-report/.test(url) && /status of 4\d\d/.test(text),
  },
  {
    // WebKit does not support COEP credentialless and says so on every page.
    // Whether to keep the header is in 2.1.0, section 9.
    why: "WebKit ignoring COEP credentialless",
    matches: ({ text }) => /Cross-Origin-Embedder-Policy header value 'credentialless'/.test(text),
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
    // Every page's logo links the homepage, so its font, glass ground and
    // makers' marks come along. Told from this page's own preloads, which
    // still fail, by its server HTML, since WebKit names no page. Turning
    // prefetch off is the fix weighed in 2.1.0, section 9.
    why: "the files of a page Next fetched ahead",
    matches: ({ text }, own) => {
      const url = preloaded(text);
      return url !== undefined && !own.has(file(url));
    },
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
 * preloads (ownPreloads).
 */
export function expected(
  line: ConsoleLine,
  documents: ReadonlySet<string>,
  allow: readonly RegExp[],
  own: ReadonlySet<string>,
): boolean {
  if (EXPECTED_CONSOLE.some((known) => known.matches(line, own))) return true;
  if (documents.has(line.url) && /^Failed to load resource/.test(line.text)) return true;
  return allow.some((pattern) => pattern.test(said(line)));
}
