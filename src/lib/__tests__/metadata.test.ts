/**
 * @jest-environment node
 */
import { appPages, metadataOf } from "../../__tests__/helpers/app-pages";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { LOCALES, localePath } from "../locale";
import {
  DESCRIPTION_RANGE,
  INDEXABLE_ROBOTS,
  NOINDEX_ROBOTS,
  OG_IMAGE_ALT,
  OG_IMAGES,
  TITLE_RANGE,
  fullTitle,
  pageMetadata,
  shareImage,
} from "../metadata";

const text = (n: number) => "x".repeat(n);
/** A title whose full form (with " | Smarthaus") is exactly n characters. */
const titleOf = (n: number) => text(n - " | Smarthaus".length);
const ok = { path: "/p", title: titleOf(40), description: text(140), index: true };

describe("pageMetadata", () => {
  it("sets the canonical and og:url from one path, so they cannot disagree", () => {
    const m = pageMetadata(ok);
    expect(m.alternates).toEqual({
      canonical: "/p",
      languages: { en: "/p", ar: "/ar/p", "x-default": "/p" },
    });
    expect(m.openGraph).toMatchObject({ url: "/p", locale: "en_AE", alternateLocale: ["ar_AE"] });
  });

  it("puts the Arabic under /ar, naming the English as the other language", () => {
    const m = pageMetadata({ ...ok, locale: "ar" });
    expect(m.alternates).toEqual({
      canonical: "/ar/p",
      languages: { en: "/p", ar: "/ar/p", "x-default": "/p" },
    });
    expect(m.openGraph).toMatchObject({
      url: "/ar/p",
      locale: "ar_AE",
      alternateLocale: ["en_AE"],
    });
    expect(pageMetadata({ ...ok, path: "/", locale: "ar" }).alternates).toMatchObject({
      canonical: "/ar",
      languages: { en: "/", ar: "/ar" },
    });
  });

  it("carries the shared card fields a page's own openGraph would otherwise drop", () => {
    const m = pageMetadata(ok);
    expect(m.openGraph).toMatchObject({
      type: "website",
      locale: "en_AE",
      siteName: "Smarthaus",
      images: OG_IMAGES,
    });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", images: [OG_IMAGES[0]] });
  });

  it("puts the full title, template applied, on the cards", () => {
    const m = pageMetadata({ ...ok, title: "Accessibility statement" });
    expect(m.title).toBe("Accessibility statement");
    expect(m.openGraph).toMatchObject({ title: "Accessibility statement | Smarthaus" });
    expect(m.twitter).toMatchObject({ title: "Accessibility statement | Smarthaus" });
  });

  it("bypasses the template for an absolute title", () => {
    const title = "Book a site visit in Dubai | Smarthaus";
    const m = pageMetadata({ ...ok, title, absolute: true });
    expect(m.title).toEqual({ absolute: title });
    expect(m.openGraph).toMatchObject({ title });
  });

  it("gives an indexable page the full robots line, and a draft noindex", () => {
    expect(pageMetadata(ok).robots).toEqual(INDEXABLE_ROBOTS);
    expect(pageMetadata({ ...ok, index: false }).robots).toEqual(NOINDEX_ROBOTS);
    expect(INDEXABLE_ROBOTS).toMatchObject({ "max-image-preview": "large", "max-snippet": -1 });
  });

  describe("the length rule, on indexable pages", () => {
    const [tMin, tMax] = TITLE_RANGE;
    const [dMin, dMax] = DESCRIPTION_RANGE;

    it.each([tMin, tMax])("accepts a %i-character title", (n) => {
      expect(() => pageMetadata({ ...ok, title: titleOf(n) })).not.toThrow();
    });

    it.each([tMin - 1, tMax + 1])("refuses a %i-character title, naming the rule", (n) => {
      expect(() => pageMetadata({ ...ok, title: titleOf(n) })).toThrow(
        new RegExp(`${n} characters.*${tMin}-${tMax}`),
      );
    });

    it("counts an absolute title as written", () => {
      expect(() => pageMetadata({ ...ok, title: text(29), absolute: true })).toThrow();
      expect(() => pageMetadata({ ...ok, title: text(30), absolute: true })).not.toThrow();
    });

    it.each([dMin, dMax])("accepts a %i-character description", (n) => {
      expect(() => pageMetadata({ ...ok, description: text(n) })).not.toThrow();
    });

    it.each([dMin - 1, dMax + 1])("refuses a %i-character description", (n) => {
      expect(() => pageMetadata({ ...ok, description: text(n) })).toThrow(
        new RegExp(`${n} characters`),
      );
    });

    it("does not hold a draft to it: snippet length means nothing for a noindex page", () => {
      expect(() =>
        pageMetadata({ path: "/about", title: "About", description: "Short.", index: false }),
      ).not.toThrow();
    });
  });

  it.each(["contact", "//evil.example", "/a?b=1", "/a#b", ""])("refuses the path %p", (path) => {
    expect(() => pageMetadata({ ...ok, path })).toThrow("not a clean site-relative path");
  });

  it("builds the full title with the site name unless absolute", () => {
    expect(fullTitle({ title: "Pricing" })).toBe("Pricing | Smarthaus");
    expect(fullTitle({ title: "Pricing", absolute: true })).toBe("Pricing");
  });
});

// Routes that are not pages a visitor browses: a dev preview and the e2e
// error fixture. Both are noindex or 404 in production on their own terms.
// The Studio, outside [lang], is the editors' app, not a page: next-sanity's
// own noindex metadata, checked in src/app/studio/__tests__/page.test.tsx.
const NOT_BROWSED = new Set(["/loader-preview", "/e2e-error"]);

describe("every page's metadata", () => {
  const all = appPages();

  it("finds the pages, so the sweep below is not vacuous", () => {
    expect(all.map(([route]) => route)).toEqual(
      expect.arrayContaining(["/", "/contact", "/accessibility", "/privacy", "/packages"]),
    );
  });

  it.each(all.filter(([route]) => !NOT_BROWSED.has(route)))(
    "%s names itself as canonical and og:url, in both languages, with a robots line",
    async (route, file, slug) => {
      for (const locale of LOCALES) {
        // A page whose content is in Sanity builds its metadata from it
        // (generateMetadata); the seed stands in for the dataset here.
        const metadata = await metadataOf(file, locale, slug);
        const own = localePath(route, locale);
        expect(metadata.alternates).toEqual({
          canonical: own,
          languages: { en: route, ar: localePath(route, "ar"), "x-default": route },
        });
        // Every page shares the site's two cards, except an article (since
        // 2026-11-14), a solution page (since its menu picture stopped being
        // stock, 2026-12-13) and About and Contact (since theirs did,
        // 2026-12-19), each shared with its own picture.
        const images = /^\/(blog|solutions)\/|^\/(about|contact)$/.test(route)
          ? [expect.objectContaining({ width: 1200, height: 630 })]
          : OG_IMAGES;
        expect(metadata.openGraph).toMatchObject({ url: own, images });
        expect([INDEXABLE_ROBOTS, NOINDEX_ROBOTS]).toContainEqual(metadata.robots);
      }
    },
  );
});

describe("an article's metadata", () => {
  const article = {
    ...ok,
    path: "/blog/one-home-five-vendors",
    image: { src: "https://cdn.sanity.io/images/p/d/abc-1000x562.png", alt: "A living room" },
    article: { published: "2026-11-05", author: "Sunil Pareek" },
  };

  it("is shared as an article, with its date and its author", () => {
    expect(pageMetadata(article).openGraph).toMatchObject({
      type: "article",
      publishedTime: "2026-11-05",
      authors: ["Sunil Pareek"],
    });
  });

  it("says when it was last changed, once it has been", () => {
    const modified = "2026-11-10T09:00:00Z";
    const meta = pageMetadata({ ...article, article: { ...article.article, modified } });
    expect(meta.openGraph).toMatchObject({ modifiedTime: modified });
    expect(pageMetadata(article).openGraph).not.toHaveProperty("modifiedTime");
  });

  it("carries its own picture, cropped to a card, in place of the site's two", () => {
    const meta = pageMetadata(article);
    const card = {
      url: "https://cdn.sanity.io/images/p/d/abc-1000x562.png?w=1200&h=630&fit=crop&auto=format",
      width: 1200,
      height: 630,
      alt: "A living room",
    };
    expect(meta.openGraph).toMatchObject({ images: [card] });
    expect(meta.twitter).toMatchObject({ images: [card] });
  });

  it("crops to the height a page names, so a tall picture shows the part it wants", () => {
    const image = { ...article.image, focusY: 0.76 };
    const meta = pageMetadata({ ...article, image });
    const [card] = meta.openGraph!.images as { url: string }[];
    expect(card!.url).toBe(
      "https://cdn.sanity.io/images/p/d/abc-1000x562.png?w=1200&h=630&fit=crop&crop=focalpoint&fp-x=0.5&fp-y=0.76&auto=format",
    );
  });

  it("leaves every other page a website with the site's cards", () => {
    const meta = pageMetadata(ok);
    expect(meta.openGraph).toMatchObject({ type: "website", images: OG_IMAGES });
    expect(meta.openGraph).not.toHaveProperty("publishedTime");
    expect(meta.openGraph).not.toHaveProperty("authors");
  });
});

describe("a page's own share card", () => {
  it("comes from its picture once that picture is ours, and never from a stock one", () => {
    const ours = { src: "https://cdn.sanity.io/images/p/d/wall-panel.jpg", alt: "A wall panel" };
    expect(shareImage(ours)).toEqual({ image: ours });
    // Ticked "Temporary stock image" in the Studio, or no picture at all: the
    // page keeps the site's own cards.
    expect(shareImage({ ...ours, stock: true })).toEqual({});
    expect(shareImage(undefined)).toEqual({});
  });

  it("carries the height to crop at, when a page names one", () => {
    const ours = { src: "https://cdn.sanity.io/images/p/d/skyline.jpg", alt: "A skyline" };
    expect(shareImage(ours, 0.76)).toEqual({ image: { ...ours, focusY: 0.76 } });
    expect(shareImage({ ...ours, stock: true }, 0.76)).toEqual({});
  });
});

describe("the default share card's alt", () => {
  it("quotes the footer's tagline, which the card carries in its pixels", () => {
    expect(OG_IMAGE_ALT).toContain(`"${SITE_SETTINGS.footer.tagline}"`);
    expect(OG_IMAGE_ALT).not.toContain("Smarter living");
  });
});
