import { OG_IMAGES, SITE_NAME, SITE_VIEWPORT } from "../../lib/metadata";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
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
import { ChatBox } from "../../components/ChatBox";
import { chatFromEnv } from "../../lib/chat";
import { JsonLd, siteGraph } from "../../components/Schema";
import { VisualEditing } from "next-sanity/visual-editing";
import { getPricingPage, getSettings } from "../../sanity/content";
import { inDraftMode } from "../../sanity/draft";
import { CONSENT_BOOT_SCRIPT } from "../../lib/consent-boot";
import { LOCALES, OG_LOCALE, direction, isLocale, type Locale } from "../../lib/locale";
import { ui } from "../../content/ui";
import { FONT_VARIABLES } from "../../lib/fonts";

// Every page in both languages. An address no page answers is not this
// layout's: the rewrite in next.config.ts sends /fr to /en/fr, no route
// matches it, and Next serves src/app/global-not-found.tsx. A catch-all here
// that called notFound() was tried first: a notFound() thrown while a page is
// rendered on request escapes server rendering in Next 16, so every such 404
// came back as an empty error shell, blank without JavaScript (found
// 2026-12-04). No `dynamicParams = false` either: Next applies it to every
// segment below, an unknown article included. The rewrite only ever hands
// this layout en or ar, and localeOf 404s the rest.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

async function localeOf(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  return isLocale(lang) ? lang : notFound();
}

/**
 * The origin every relative metadata URL is resolved against: og:image, og:url
 * and the canonical link. NEXT_PUBLIC_SITE_URL when a build sets one, else
 * smarthaus.ae, the canonical host. Since 2.1.0 the site runs on Cloudflare,
 * with no preview deployments at hosts of their own to resolve to instead.
 */
function metadataOrigin(): URL {
  return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://smarthaus.ae");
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

export const viewport: Viewport = SITE_VIEWPORT;

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const locale = await localeOf(params);
  const [settings, pricing, preview] = await Promise.all([
    getSettings(locale),
    getPricingPage(locale),
    inDraftMode(),
  ]);
  const t = ui(locale);
  return (
    // suppressHydrationWarning: the consent boot script sets data-consent on
    // <html> before React hydrates, which is its whole job. It covers this
    // element's own attributes only, never its children.
    <html lang={locale} dir={direction(locale)} className={FONT_VARIABLES} suppressHydrationWarning>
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
          The chat box, at any hour: out of hours it takes a question for the
          morning. The WhatsApp link whenever the chat is off (src/lib/chat.ts,
          chatFromEnv). After back-to-top, which it stacks above, and before
          the consent banner.
        */}
        <ChatBox
          hours={settings.contact.hours}
          alias={chatFromEnv()?.alias[locale]}
          whatsapp={settings.contact.whatsapp}
        />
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
        {/* The business and the site, once per page (SEO System §9). Last, so the
            skip link stays the first child of <body>. */}
        <JsonLd data={siteGraph(settings, pricing.tiers)} />
        {/* The Studio's click-to-edit overlay, in draft mode only: a visitor
            never has the draft cookie, so never loads this. */}
        {preview ? <VisualEditing /> : null}
      </body>
    </html>
  );
}
