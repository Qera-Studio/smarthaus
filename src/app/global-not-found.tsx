import type { Metadata, Viewport } from "next";
// First, as in the layout: the reset and base styles, and the 404's own rules.
import "../styles/globals.scss";
import { NotFoundWays } from "../components/NotFoundWays";
import { ParticleText } from "../components/ParticleText";
import { ui } from "../content/ui";
import { FONT_VARIABLES } from "../lib/fonts";
import { SITE_NAME, SITE_VIEWPORT } from "../lib/metadata";

// No `robots`: Next writes the noindex line for a 404 itself.
export const metadata: Metadata = {
  title: `${ui("en").notFoundTitle} | ${SITE_NAME}`,
};

export const viewport: Viewport = SITE_VIEWPORT;

/**
 * The 404 for an address no page answers (/fr, /ar/x, /solutions/a/b, an
 * unknown solution), with the real 404 status and fully in the server HTML,
 * so it reads without JavaScript. Next serves it before any layout, with
 * `experimental.globalNotFound` in next.config.ts: the site's root layout is
 * under [lang], and a notFound() thrown there while a page is rendered on
 * request escapes server rendering, leaving an empty error shell (found
 * 2026-12-04). That is still what an unknown article's address gets: its
 * 404 in its own language, inside the site, once the JavaScript has run
 * (src/app/[lang]/not-found.tsx).
 *
 * In both languages at once, because nothing tells it which was asked for:
 * it is built once, with no route params, and nothing in the request carries
 * the path. No nav or footer for the same reason, since theirs would be one
 * language's. Each language has its own line, its way home and three links
 * (Shivanshu, 2026-12-20; kept bare, with the two ways home alone, from
 * 2026-12-12 until then).
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr" className={FONT_VARIABLES}>
      <body>
        <main>
          <section data-not-found="page">
            {/* The real <h1> under the decorative canvas; see not-found.tsx. */}
            <div data-not-found="stage">
              <ParticleText text="404" label="404" as="h1" />
            </div>
            <div data-not-found="both">
              <NotFoundWays locale="en" />
              <NotFoundWays locale="ar" variant="outline" />
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
