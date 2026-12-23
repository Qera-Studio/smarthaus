import { DEFAULT_LOCALE, HREFLANG, LOCALES, OG_LOCALE, localePath, type Locale } from "./locale";
import type { Metadata, Viewport } from "next";
import type { Picture } from "../sanity/localize";

/**
 * Per-page metadata, built one way. Next merges metadata SHALLOWLY, so a page's
 * `openGraph` replaces the layout's whole object, and pages without one all
 * claimed the layout's og:url of "/". The canonical and og:url come from one
 * `path`, so they cannot disagree (SEO System §7).
 */

export const SITE_NAME = "Smarthaus";

// themeColor matches --color-bg-canvas in the mobile address bar. No
// maximumScale or userScalable: pinch-zoom is a WCAG 1.4.4 requirement. Here,
// not in the layout, because the global 404 has its own <html> and wears it too.
export const SITE_VIEWPORT: Viewport = {
  themeColor: "#f8f5f0",
  colorScheme: "light",
};

/**
 * What the card shows, as a picture: the mark and wordmark, the ground, and
 * the lines written on it. Redraw the card and this changes with it.
 */
export const OG_IMAGE_ALT =
  'The Smarthaus wordmark under its dome mark on dark bronze curves, with the lines "One team for everything that runs your home" and "Home Automation by Maple Technologies Security Systems LLC", www.smarthaus.ae and Dubai, U.A.E.';

/**
 * Both cards, landscape first, since Facebook and X take the first; WhatsApp,
 * Slack and iMessage crop to the square. Not the opengraph-image convention,
 * which emits exactly one og:image.
 */
export const OG_IMAGES = [
  { url: "/og-image.png", width: 1200, height: 630, alt: OG_IMAGE_ALT },
  { url: "/og-image-square.png", width: 1200, height: 1200, alt: OG_IMAGE_ALT },
];

/**
 * The robots line SEO System §2 asks for on every public page: large image
 * previews and uncapped snippets, which a bare "index, follow" does not grant.
 */
export const INDEXABLE_ROBOTS = {
  index: true,
  follow: true,
  "max-image-preview": "large",
  "max-snippet": -1,
  "max-video-preview": -1,
} as const;

/** A draft or placeholder: out of search, links still followed. */
export const NOINDEX_ROBOTS = { index: false, follow: true } as const;

/** SEO System §2, snippet ranges. Only indexable pages are held to them. */
export const TITLE_RANGE = [30, 60] as const;
export const DESCRIPTION_RANGE = [120, 160] as const;

type ShareImage = { src: string; alt: string; focusY?: number };

export type PageMetadataInput = {
  /** Site-relative path, "/" or "/contact". The canonical and og:url. */
  path: string;
  /**
   * The page's own title. The layout's template adds " | Smarthaus" unless
   * `absolute` is set, and the length rule counts the result.
   */
  title: string;
  absolute?: boolean;
  description: string;
  /** False for drafts and placeholders. */
  index: boolean;
  /**
   * The page's own share picture, in place of the site's cards. A Sanity CDN
   * address, which only the sharing site's crawler requests, never a visitor's
   * browser. `focusY` (0 top to 1 foot) is where the card is cut; default the middle.
   */
  image?: ShareImage;
  /** Set on an article: the card says so, with its date and author. */
  article?: { published: string; modified?: string; author: string };
  /** The page's language: its address, and the other language's beside it. */
  locale?: Locale;
};

/**
 * A page's share card from one of its pictures, unless it is ticked "Temporary
 * stock image": then the page keeps the site's cards.
 */
export function shareImage(
  picture: Pick<Picture, "src" | "alt" | "stock"> | undefined,
  focusY?: number,
): { image: ShareImage } | Record<string, never> {
  if (!picture || picture.stock) return {};
  const { src, alt } = picture;
  return { image: { src, alt, ...(focusY === undefined ? {} : { focusY }) } };
}

/** A share card's size, which Sanity's image pipeline crops the picture to. */
const CARD = { width: 1200, height: 630 } as const;

/** The articles' feed in a language: /feed.xml, /ar/feed.xml. localePath leaves a file's address alone. */
export const feedPath = (locale: Locale) =>
  locale === DEFAULT_LOCALE ? "/feed.xml" : `/${locale}/feed.xml`;

/** The full title a browser tab and a search result show. */
export function fullTitle({ title, absolute }: Pick<PageMetadataInput, "title" | "absolute">) {
  return absolute ? title : `${title} | ${SITE_NAME}`;
}

export function pageMetadata(input: PageMetadataInput): Metadata {
  const { path: englishPath, description, index } = input;
  const locale = input.locale ?? DEFAULT_LOCALE;
  const path = localePath(englishPath, locale);
  if (!path.startsWith("/") || path.startsWith("//") || /[?#]/.test(path)) {
    throw new Error(`pageMetadata: "${path}" is not a clean site-relative path`);
  }
  const title = fullTitle(input);
  const focusY = input.image?.focusY;
  const crop = focusY === undefined ? "" : `&crop=focalpoint&fp-x=0.5&fp-y=${focusY}`;
  const images = input.image
    ? [
        {
          url: `${input.image.src}?w=${CARD.width}&h=${CARD.height}&fit=crop${crop}&auto=format`,
          ...CARD,
          alt: input.image.alt,
        },
      ]
    : OG_IMAGES;
  if (index) {
    const [tMin, tMax] = TITLE_RANGE;
    const [dMin, dMax] = DESCRIPTION_RANGE;
    if (title.length < tMin || title.length > tMax) {
      throw new Error(
        `pageMetadata: "${title}" is ${title.length} characters; an indexable title needs ${tMin}-${tMax} (SEO System §2)`,
      );
    }
    if (description.length < dMin || description.length > dMax) {
      throw new Error(
        `pageMetadata: the description for ${path} is ${description.length} characters; an indexable page needs ${dMin}-${dMax} (SEO System §2)`,
      );
    }
  }
  return {
    title: input.absolute ? { absolute: input.title } : input.title,
    description,
    // English is the default for anyone else (hreflang).
    alternates: {
      canonical: path,
      languages: {
        ...Object.fromEntries(LOCALES.map((l) => [HREFLANG[l], localePath(englishPath, l)])),
        "x-default": englishPath,
      },
      // The articles' feed in the page's language, from every page (row 237).
      types: { "application/rss+xml": feedPath(locale) },
    },
    robots: index ? INDEXABLE_ROBOTS : NOINDEX_ROBOTS,
    openGraph: {
      ...(input.article
        ? {
            type: "article" as const,
            publishedTime: input.article.published,
            ...(input.article.modified ? { modifiedTime: input.article.modified } : {}),
            authors: [input.article.author],
          }
        : { type: "website" as const }),
      locale: OG_LOCALE[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      siteName: SITE_NAME,
      url: path,
      title,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      // The landscape only: X shows one image for this card type.
      images: [images[0]!],
    },
  };
}

/** A page's metadata input from its Sanity seo field and its own route. */
export function seoInput(
  path: string,
  seo: { title: string; absolute?: boolean; description: string; index?: boolean },
  locale: Locale = DEFAULT_LOCALE,
): PageMetadataInput {
  return {
    path,
    locale,
    title: seo.title,
    absolute: seo.absolute ?? false,
    description: seo.description,
    index: seo.index ?? false,
  };
}
