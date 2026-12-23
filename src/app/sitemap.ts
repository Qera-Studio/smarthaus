import type { MetadataRoute } from "next";
import { indexedPages } from "../sanity/content";

/**
 * The indexable pages, exactly: each route's document says whether it is in
 * search ("Show in search" in the Studio), and its last edit is the date. A
 * noindex page in a sitemap is a contradictory signal, so turning a page's
 * search switch on is also what puts it here.
 *
 * Each page twice, in English and at /ar: whether a page is in search, and when
 * it changed, are its document's, so the two always agree. No hreflang here:
 * the head declares it, and SEO System keeps it to one place (row 237).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return (await indexedPages()).flatMap(({ urls, doc }) => {
    // Our own pictures only: every stock one is temporary, and indexing it
    // would put the wrong picture in Google Images (2.1.0, section 10).
    const images = (doc.pictures ?? []).filter((p) => !p.stock).map((p) => p.src);
    return urls.map((url) => ({
      url,
      ...(doc.updatedAt ? { lastModified: doc.updatedAt } : {}),
      ...(images.length ? { images } : {}),
    }));
  });
}
