import type { Metadata, Viewport } from "next";
// First, as in the layout: the reset and base styles, and the 404's own rules.
import "../styles/globals.scss";
import { NotFoundWays } from "../components/NotFoundWays";
import { ParticleText } from "../components/ParticleText";
import { ui } from "../content/ui";
import { fontPreloads } from "../lib/fonts";
import { SITE_NAME, SITE_VIEWPORT } from "../lib/metadata";

// No `robots`: Next writes the noindex line for a 404 itself.
export const metadata: Metadata = {
  title: `${ui("en").notFoundTitle} | ${SITE_NAME}`,
};

export const viewport: Viewport = SITE_VIEWPORT;

/**
 * The 404 for an address no page answers (/fr, /ar/x, /solutions/a/b, an
 * unknown solution), served before any layout (next.config.ts) and whole in
 * the server HTML. An unknown article still gets src/app/[lang]/not-found.tsx,
 * once the JavaScript has run.
 *
 * In both languages at once, and with no nav or footer, because it is built
 * once and nothing in the request tells it which language was asked for.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr">
      <head>
        {/* Manrope's, as next/font preloaded here: the page opens in English. */}
        {fontPreloads("en").map((link) => (
          <link key={link.href} {...link} />
        ))}
      </head>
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
