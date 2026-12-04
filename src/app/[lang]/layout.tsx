import { OG_IMAGES, SITE_NAME } from "../../lib/metadata";
import type { Metadata, Viewport } from "next";
import { Manrope, Readex_Pro } from "next/font/google";
import { notFound } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
// First, so the reset and base styles are in the first chunk. The cascade
// layer ORDER no longer depends on this: every module's chunk opens with the
// order statement via _variables.scss, because on a notFound() route the
// browser sees the page's chunk before this one.
import "../../styles/globals.scss";
import { AnnouncementBar } from "../../components/AnnouncementBar";
import { Nav } from "../../components/Nav";
import { Footer } from "../../components/Footer";
import { Splash } from "../../components/Loader/Splash";
import { SPLASH_BOOT_SCRIPT } from "../../lib/splash-boot";
import { Consent } from "../../components/Consent";
import { ScrollToTop } from "../../components/ScrollToTop";
import { JsonLd, siteGraph } from "../../components/Schema";
import { VisualEditing } from "next-sanity/visual-editing";
import { getSettings } from "../../sanity/content";
import { inDraftMode } from "../../sanity/draft";
import { CONSENT_BOOT_SCRIPT } from "../../lib/consent-boot";
import { LOCALES, OG_LOCALE, direction, isLocale, type Locale } from "../../lib/locale";
import { ui } from "../../content/ui";
import { LocaleProvider } from "../../components/Locale/LocaleProvider";

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

// The Arabic face (2.1.0, Shivanshu's pick). Only the Arabic pages use it
// (globals.scss, :lang(ar)), so it is never preloaded: an English page never
// asks for it, and an Arabic one finds it through its stylesheet.
const readex = Readex_Pro({
  variable: "--font-arabic",
  subsets: ["arabic"],
  display: "swap",
  preload: false,
});

// Every page in both languages: /fr is an English 404, since the rewrite in
// next.config.ts sends it to /en/fr and [...rest] answers it. No
// `dynamicParams = false` here: Next applies it to every segment below, so
// [...rest] and an unknown article never rendered and every 404 came back as
// an empty error shell, blank without JavaScript (found 2026-12-04). The
// rewrite only ever hands this layout en or ar, and localeOf 404s the rest.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

async function localeOf(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  return isLocale(lang) ? lang : notFound();
}

/**
 * The origin every relative metadata URL is resolved against.
 *
 * smarthaus.ae in production, because that is the canonical host and what must
 * appear in og:url and the canonical link once the domain is live.
 *
 * Anywhere else, the deployment's own host. Hardcoding the production domain
 * made og:image absolute to smarthaus.ae on EVERY deployment, including preview
 * builds and the vercel.app URL — so a shared link carried an image URL that
 * does not resolve while the domain is unconfigured, and WhatsApp, Slack and
 * iMessage all rendered a text-only card. The tags were correct; the image
 * behind them 404'd.
 *
 * VERCEL_ENV is "production" only for production deploys, so previews resolve
 * to themselves and their cards work too. VERCEL_PROJECT_PRODUCTION_URL is the
 * production domain as Vercel knows it, which is the vercel.app host until a
 * custom domain is attached and the real domain afterwards.
 */
function metadataOrigin(): URL {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) return new URL(site);

  if (process.env.VERCEL_ENV !== "production") {
    const preview = process.env.VERCEL_URL;
    if (preview) return new URL(`https://${preview}`);
  }

  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return new URL(`https://${production}`);

  return new URL("https://smarthaus.ae");
}

// The site-wide fallback. Every page sets its own through pageMetadata()
// (src/lib/metadata.ts), which owns the canonical, og:url and robots; this is
// only what a route without one (the 404, the error pages) is left with. It
// sets no og:url and no canonical, because a fallback that names "/" is
// exactly how every page came to claim it was the homepage.
export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const locale = await localeOf(params);
  const { seo } = await getSettings(locale);
  return {
    title: { template: `%s | ${SITE_NAME}`, default: seo.defaultTitle },
    description: seo.defaultDescription,
    metadataBase: metadataOrigin(),
    openGraph: {
      type: "website",
      locale: OG_LOCALE[locale],
      siteName: SITE_NAME,
      images: OG_IMAGES,
    },
    twitter: {
      // No `site` or `creator`: both take a real @handle, and the brand's X
      // account is still a placeholder link in the footer.
      card: "summary_large_image",
      images: [OG_IMAGES[0]!],
    },
  };
}

// themeColor paints the browser chrome (mobile Safari/Chrome address bar) to
// match --color-bg-canvas, so the viewport reads as one surface. No
// maximumScale or userScalable limits — pinch-zoom is a WCAG 1.4.4 requirement.
export const viewport: Viewport = {
  themeColor: "#f8f5f0",
  colorScheme: "light",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const locale = await localeOf(params);
  const [settings, preview] = await Promise.all([getSettings(locale), inDraftMode()]);
  const t = ui(locale);
  return (
    // suppressHydrationWarning: the consent boot script sets data-consent on
    // <html> before React hydrates, which is its whole job. It covers this
    // element's own attributes only, never its children.
    <html
      lang={locale}
      dir={direction(locale)}
      className={`${manrope.variable} ${readex.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/*
          Runs before first paint and decides whether the cookie banner, which
          is in the server HTML, shows (src/lib/consent-boot.ts). Production
          only: the development build forces the banner open on every load.
        */}
        {process.env.NODE_ENV !== "development" && (
          <script dangerouslySetInnerHTML={{ __html: CONSENT_BOOT_SCRIPT }} />
        )}
        {/*
          Decides before first paint whether this load gets the splash: the
          first full load in a tab does, nothing after it
          (src/lib/splash-boot.ts). Development too, so dev shows what
          production does; open a new tab to see it again.
        */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_BOOT_SCRIPT }} />
        {/* The sitemap, found from the page as well as from robots.txt (SEO
            System, the sitemap section). Next's metadata has no field for it. */}
        <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          {/*
          FIRST child of <body>, deliberately: it is in the server HTML, so it
          can cover the viewport from the very first paint. Hidden unless the
          boot script above has shown it; see Splash.tsx.
        */}
          <Splash label={t.loading} />
          <a href="#main-content" className="skip-link">
            {t.skipLink}
          </a>
          <AnnouncementBar />
          <Nav />
          <main id="main-content">{children}</main>
          {/* Sibling of main, not inside it: contentinfo is only a landmark as a
            direct child of body. The footer reserves the mobile nav's height
            itself, since the reservation on main does not reach it. */}
          <Footer />
          {/*
          After the footer, so it is last in the tab order rather than standing
          between a keyboard visitor and the page.

          Anchored bottom-inline-END, and the consent banner is
          bottom-inline-start — but that does NOT keep them apart. Below lg the
          banner spans the full width between the nav insets and both are
          anchored to the same inset-block-end calc, so they land on the same
          line: measured on a Pixel 7, both ended at 747 with the banner's
          "Choose what to share" directly over this button. The banner is
          --z-overlay against this button's --z-sticky, so it swallowed every
          click and e2e/scroll-to-top.spec.ts failed on both phone projects.

          ScrollToTop.module.scss moves the button above the banner while it is
          up, keyed off a height the banner publishes as --consent-block-size.
        */}
          <ScrollToTop />
          {/*
          Last in the body, after the footer.

          Position in the source matters for two reasons. It is a
          fixed-position region, so it paints last and sits above the page
          without needing to out-rank anything in the stacking context beyond
          the nav. And it is last in document order, so it comes after the
          content rather than standing between a keyboard visitor and the page.

          Document order is the guarantee — NOT "the banner never takes the
          first Tab". Safari omits links from the Tab sequence by default, so on
          iOS the banner's buttons are the first tab stops simply because they
          are the first focusable elements Safari counts. That is Safari's
          behaviour for the whole site rather than something this introduces
          (with no banner, Tab on a fresh load focuses nothing there at all),
          and it is why e2e/consent.spec.ts asserts DOM position instead.

          Deliberately NOT a modal: no scrim, no focus trap, and the page stays
          scrollable and readable behind it. A visitor may ignore this
          indefinitely. See Consent.tsx for why, and for what it does not do
          (it loads no analytics).
        */}
          <Consent />
          {/*
          Vercel Web Analytics and Speed Insights.

          NOT consent-gated, and that is a decision rather than an oversight.
          The consent banner above exists for GA4 and Microsoft Clarity, which
          set cookies and build a cross-session profile. These two do neither:
          Vercel's own privacy documentation states there are no cookies of any
          kind, no cross-site identifier, and that a visitor is a hash of the
          incoming request which is discarded after 24 hours. There is nothing
          for a visitor to consent to or withdraw, and a banner entry offering
          to turn off something that stores nothing would be noise.

          If that ever changes — a cookie, a persistent id, anything that
          survives the session — they move behind the banner with the other two
          and the privacy policy is rewritten in the same change.

          Last in the body, after Consent, so nothing analytics-related stands
          between a keyboard visitor and the page.

          ON VERCEL ONLY. Both scripts load from /_vercel/insights/script.js and
          /_vercel/speed-insights/script.js — first-party paths served by the
          PLATFORM, not by this app, which is why no CSP change was needed:
          `default-src 'self'` already covers them.

          Off-platform those paths do not exist. `next start` falls through to
          the 404 handler and returns text/plain, the browser refuses to execute
          it, and Lighthouse's errors-in-console audit fails: best-practices
          dropped 0.96 to 0.93 and failed the >= 0.95 gate on a build that would
          have been perfectly healthy in production. A gate that is red locally
          and green in production is the failure mode CLAUDE.md already
          describes for the JS budget — a real regression would look identical
          to the standing noise.

          So they mount only where they work. VERCEL is set on every Vercel
          build and on no other, which also keeps two dead script tags out of
          local and CI HTML.
        */}
          {process.env.VERCEL ? (
            <>
              <Analytics />
              <SpeedInsights />
            </>
          ) : null}
          {/* The business and the site, once per page (SEO System §9). Last, so the
            skip link stays the first child of <body>. */}
          <JsonLd data={siteGraph(settings)} />
          {/* The Studio's click-to-edit overlay, in draft mode only: a visitor
            never has the draft cookie, so never loads this. */}
          {preview ? <VisualEditing /> : null}
        </LocaleProvider>
      </body>
    </html>
  );
}
