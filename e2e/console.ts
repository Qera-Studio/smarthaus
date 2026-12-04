/*
 * ## The console is clean, or the test fails
 *
 * Anyone who opens the console on smarthaus.ae should see nothing (Shivanshu,
 * 2026-11-21). So every test fails on any console line, of any level, or any
 * uncaught page error, but for the few below, each there for a reason that is
 * not this site's code doing something wrong. A test that provokes a line on
 * purpose names it with
 *   test.use({ consoleAllow: [/the line/] });
 * Contexts a test creates itself are not watched.
 */
export type ConsoleLine = { text: string; url: string };

export const EXPECTED_CONSOLE: readonly { why: string; matches: (line: ConsoleLine) => boolean }[] =
  [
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
      matches: ({ text }) =>
        /Cross-Origin-Embedder-Policy header value 'credentialless'/.test(text),
    },
    {
      // Headless Chromium paints the glass in software and warns as it reads
      // it back; nothing in src/ calls readPixels (2.1.0, section 9).
      why: "headless Chromium's GPU stall",
      matches: ({ text }) => /GPU stall due to ReadPixels/.test(text),
    },
  ];

/**
 * Whether a console line is one a test may hear: on the list above, a
 * document's own error status (`documents`, the navigations that answered
 * 400 or more, whose status the test asserts), or one the test named.
 */
export function expected(
  line: ConsoleLine,
  documents: ReadonlySet<string>,
  allow: readonly RegExp[],
): boolean {
  if (EXPECTED_CONSOLE.some((known) => known.matches(line))) return true;
  if (documents.has(line.url) && /^Failed to load resource/.test(line.text)) return true;
  return allow.some((pattern) => pattern.test(line.text));
}
