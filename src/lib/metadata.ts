import { DEFAULT_LOCALE, HREFLANG, LOCALES, OG_LOCALE, localePath, type Locale } from "./locale";
import type { Metadata, Viewport } from "next";
import type { Picture } from "../sanity/localize";

/**
 * Per-page metadata, built one way everywhere.
 *
 * Why a helper: Next merges metadata SHALLOWLY, so a page that sets `openGraph`
 * replaces the layout's whole object, images and site name included. Pages
 * that set none inherited the layout's `og:url` of "/", so every page told
 * social cards and crawlers it was the homepage (found 2026-09-26). This sets
 * the canonical and og:url from one `path`, so they cannot disagree (SEO
 * System §7), and carries the shared card fields every time.
 */

export const SITE_NAME = "Smarthaus";

// themeColor paints the browser chrome (mobile Safari/Chrome address bar) to
// match --color-bg-canvas, so the viewport reads as one surface. No
// maximumScale or userScalable limits — pinch-zoom is a WCAG 1.4.4 requirement.
// Here, not in the layout, because the 404 for an address no page answers
// has its own <html> and wears the same.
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
 * Both cards, landscape first. Declared here rather than by the
 * opengraph-image file convention, which emits exactly one og:image and drops
 * any array beside it; the square is what WhatsApp, Slack and iMessage crop to.
 * Order matters: Facebook and X take the first.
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
   * The page's own share picture, in place of the site's two cards: an
   * article's main picture. A Sanity CDN address, which only the crawler of
   * the site it is shared on ever requests, never a visitor's browser.
   * `focusY`, from 0 at the top to 1 at the foot, is where the card is cut
   * from a tall picture; without it, the middle.
   */
  image?: ShareImage;
  /** Set on an article: the card says so, with its date and author. */
  article?: { published: string; modified?: string; author: string };
  /** The page's language: its address, and the other language's beside it. */
  locale?: Locale;
};

/**
 * A page's own share card from one of its pictures, once it is ours: a
 * picture ticked "Temporary stock image" gives none, and the page keeps the
 * site's cards. So replacing a picture and unticking it in the Studio is all
 * it takes (2026-12-04). The articles keep their stock pictures as cards, as
 * they have since 2026-11-14.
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
    // Each page in both languages, English the default for anyone else
    // (SEO System, hreflang). Arabic is the same page at /ar.
    alternates: {
      canonical: path,
      languages: {
        ...Object.fromEntries(LOCALES.map((l) => [HREFLANG[l], localePath(englishPath, l)])),
        "x-default": englishPath,
      },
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
