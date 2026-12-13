"use client";

import { FALLBACK_CONTACT as C } from "../lib/contact";

/**
 * Its look, as the brand's values flattened (the tokens' custom properties do
 * not exist here). A <style> of its own, not a stylesheet: Next preloads this
 * page's stylesheet on every page, and the browser warned on every page that
 * it went unused (2026-12-04). The test holds each value to _variables.scss.
 */
export const GLOBAL_ERROR_CSS = [
  "body{margin:0;background-color:#f8f5f0;color:#14110e;font-family:system-ui,sans-serif}",
  "main{display:grid;place-items:center;align-content:center;gap:24px;min-block-size:100svh;padding-inline:24px;text-align:center}",
  "h1{margin:0;font-size:2rem}",
  "p{max-inline-size:42ch;margin:0;line-height:1.6}",
  "a{color:inherit}",
  "button{padding-block:12px;padding-inline:24px;border:0;border-radius:0;background-color:#0a0807;color:#f0e9dd;font:inherit}",
  "button:focus-visible{outline:2px solid #0a0807;outline-offset:3px}",
  "small{font-size:.875rem}",
].join("");

/**
 * The last resort: an error in the root layout itself, where error.tsx cannot
 * help because the layout it would render inside is what broke. Next renders
 * this as the whole document, without the site's global styles or tokens.
 *
 * Same rules as error.tsx: nothing from the error but its digest.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en" dir="ltr">
      <head>
        <title>Something went wrong | Smarthaus</title>
        <style>{GLOBAL_ERROR_CSS}</style>
      </head>
      <body>
        <main>
          <h1>Something went wrong on our side</h1>
          <p>
            The site could not load. Try again, or call us on{" "}
            <a href={`tel:${C.phoneE164}`}>{C.phoneDisplay}</a> or write to{" "}
            <a href={`mailto:${C.email}`}>{C.email}</a>.
          </p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
          {error.digest ? (
            <p>
              <small>Reference: {error.digest}</small>
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
