// The site's two languages (2.1.0). English lives at the root and Arabic under
// /ar, with the English slugs (/ar/solutions/cameras). Nothing switches by the
// browser's language: a visitor changes it only with the toggle (docs/project-guide.md,
// 3.2.5 Change on Request).

export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const isLocale = (value: unknown): value is Locale =>
  (LOCALES as readonly unknown[]).includes(value);

export const direction = (locale: Locale): "ltr" | "rtl" => (locale === "ar" ? "rtl" : "ltr");

/**
 * Whether an element is in right-to-left text, by the dir attribute the
 * layout sets on <html>: what a sideways gesture, an arrow key or scrollLeft
 * means flips with it. Not the computed CSS direction, which the hero strip
 * pins to ltr for its loop.
 */
export const isRtl = (el: Element | null | undefined): boolean =>
  el?.closest("[dir]")?.getAttribute("dir") === "rtl";

/** The language tags search and sharing use: hreflang, og:locale. */
export const HREFLANG: Readonly<Record<Locale, string>> = { en: "en", ar: "ar" };
export const OG_LOCALE: Readonly<Record<Locale, string>> = { en: "en_AE", ar: "ar_AE" };

/**
 * A page's path in a locale: unchanged in English, under /ar in Arabic. What
 * is not a page is left alone: another site, a phone number, a fragment
 * alone, and a file (/llms.txt, /hero/a.png), which has one address.
 */
export function localePath(path: string, locale: Locale): string {
  if (locale === DEFAULT_LOCALE || !path.startsWith("/") || path.startsWith("//")) return path;
  if (/\.[a-z0-9]+$/i.test(path.split(/[?#]/)[0]!)) return path;
  if (path === "/ar" || path.startsWith("/ar/") || /^\/ar[?#]/.test(path)) return path;
  if (path === "/" || /^\/[?#]/.test(path)) return `/ar${path.slice(1)}`;
  return `/ar${path}`;
}

/**
 * A pathname's locale, and the path it would have in English. An English page
 * is built at /en/... and served at its own path by a rewrite, and while it
 * is prerendered usePathname() says /en/packages, not /packages: so /en is
 * read as English and dropped too, or a link built from it carries /en into
 * the page (found 2026-12-04 in the WhatsApp message, and aria-current).
 */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  for (const locale of LOCALES) {
    if (pathname === `/${locale}` || pathname === `/${locale}/`) return { locale, path: "/" };
    if (pathname.startsWith(`/${locale}/`)) return { locale, path: pathname.slice(3) };
  }
  return { locale: DEFAULT_LOCALE, path: pathname };
}
