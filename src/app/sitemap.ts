import type { MetadataRoute } from "next";
import { routes } from "../sanity/content";
import { HREFLANG, LOCALES, localePath } from "../lib/locale";

const BASE_URL = "https://smarthaus.ae";
const url = (path: string) => (path === "/" ? BASE_URL : `${BASE_URL}${path}`);

/**
 * The indexable pages, exactly: each route's document says whether it is in
 * search ("Show in search" in the Studio), and its last edit is the date. A
 * noindex page in a sitemap is a contradictory signal, so turning a page's
 * search switch on is also what puts it here.
 *
 * Each page twice, in English and at /ar, each naming the other (SEO System,
 * hreflang): whether a page is in search, and when it changed, are its
 * document's, so the two always agree.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = await Promise.all(
    (await routes()).map(async (r) => ({ ...r, doc: await r.load() })),
  );
  return pages
    .filter(({ doc }) => doc.seo.index)
    .flatMap(({ path, doc }) => {
      // Our own pictures only: every stock one is temporary, and indexing it
      // would put the wrong picture in Google Images (2.1.0, section 10).
      const images = (doc.pictures ?? []).filter((p) => !p.stock).map((p) => p.src);
      const languages = Object.fromEntries(
        LOCALES.map((locale) => [HREFLANG[locale], url(localePath(path, locale))]),
      );
      return LOCALES.map((locale) => ({
        url: url(localePath(path, locale)),
        ...(doc.updatedAt ? { lastModified: doc.updatedAt } : {}),
        ...(images.length ? { images } : {}),
        alternates: { languages },
      }));
    });
}
