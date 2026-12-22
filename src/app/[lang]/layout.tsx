import { OG_IMAGES, SITE_NAME, SITE_VIEWPORT } from "../../lib/metadata";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
// First, so the reset and base styles are in the first chunk. The layer order
// does not depend on it: every chunk opens with it (scripts/assert-layer-order.mjs).
import "../../styles/globals.scss";
import { AnnouncementBar } from "../../components/AnnouncementBar";
import { Nav } from "../../components/Nav";
import { Footer } from "../../components/Footer";
import { LogoDefs } from "../../components/Logo";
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
import { fontPreloads } from "../../lib/fonts";

// Every page in both languages. An address no page answers matches no route
// and gets src/app/global-not-found.tsx: no catch-all calling notFound() here,
// which on request leaves an empty shell, blank without JavaScript. No
// `dynamicParams = false`: Next applies it to every segment below, an unknown
// article included.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

async function localeOf(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  return isLocale(lang) ? lang : notFound();
}

/**
 * The origin relative metadata URLs (og:image, og:url, the canonical) resolve
 * against: NEXT_PUBLIC_SITE_URL when a build sets one, else the canonical host.
 */
function metadataOrigin(): URL {
  return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://smarthaus.ae");
}

// Only a fallback for routes without pageMetadata() (the 404, the error
// pages). No og:url or canonical: a fallback naming "/" made every page claim
// to be the homepage.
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
    // suppressHydrationWarning: the boot scripts set attributes on <html>
    // before React hydrates. It covers this element's own attributes only.
    <html lang={locale} dir={direction(locale)} suppressHydrationWarning>
      <head>
        {fontPreloads(locale).map((link) => (
          <link key={link.href} {...link} />
        ))}
        {/* Decides before first paint whether the banner shows; development forces it open. */}
        {process.env.NODE_ENV !== "development" && (
          <script dangerouslySetInnerHTML={{ __html: CONSENT_BOOT_SCRIPT }} />
        )}
        {/* Decides before first paint whether this load gets the splash (a tab's first). */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_BOOT_SCRIPT }} />
        {/* Next's metadata has no field for the sitemap link. */}
        <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
        {/*
          The analytics hosts' names looked up early, only on a build with each
          id. A lookup, never a connection: Clarity is off for a decline or an
          opt-out signal and GA4 waits for an accept, and preconnect would
          reach Microsoft or Google before either is allowed.
        */}
        {process.env.NEXT_PUBLIC_CLARITY_ID && (
          <>
            <link rel="dns-prefetch" href="https://www.clarity.ms" />
            <link rel="dns-prefetch" href="https://scripts.clarity.ms" />
          </>
        )}
        {process.env.NEXT_PUBLIC_GA_ID && (
          <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        )}
      </head>
      <body>
        {/* First in <body>, so it covers the screen from the first paint. */}
        <Splash label={t.loading} />
        <a href="#main-content" className="skip-link">
          {t.skipLink}
        </a>
        <AnnouncementBar />
        {/* The logo's paths, once, for the nav's and the footer's <use>. */}
        <LogoDefs />
        <Nav />
        <main id="main-content">{children}</main>
        {/* Outside main: contentinfo is a landmark only as a child of body. */}
        <Footer />
        {/*
          After the footer, so it is late in the tab order. It clears the
          banner by the height ConsentShell publishes (--consent-block-size).
        */}
        <ScrollToTop />
        {/* The chat box, or the WhatsApp link while the chat is off (chatFromEnv). */}
        <ChatBox
          hours={settings.contact.hours}
          alias={chatFromEnv()?.alias[locale]}
          whatsapp={settings.contact.whatsapp}
        />
        {/*
          Late in the body, so it paints above the page and comes after the
          content in the tab order. Document order is the guarantee, not the
          first Tab: Safari skips links by default, so on iOS the banner's
          buttons come first anyway (e2e/consent.spec.ts asserts DOM position).
        */}
        <Consent />
        {/* The business and the site, once per page (SEO System §9). */}
        <JsonLd data={siteGraph(settings, pricing.tiers, locale)} />
        {/* The Studio's click-to-edit overlay, in draft mode only. */}
        {preview ? <VisualEditing /> : null}
      </body>
    </html>
  );
}
