// The site's one way to read content. Server-only: nothing in the browser
// imports it, so no Sanity code or request reaches a visitor.
//
// Published documents are cached under one tag, which /api/revalidate expires
// on a publish; if the re-render throws, Next keeps the last good page.
//
// In draft mode (the Studio's Presentation tool) the same call reads drafts with
// the server-only Viewer token, uncached, and marks copy for click-to-edit.
import { DEFAULT_LOCALE, type Locale } from "../lib/locale";
import { client } from "./client";
import { inDraftMode } from "./draft";
import { dataset, SANITY_TAG } from "./env";
import { localize } from "./localize";

const QUERY = "*[_id == $id][0]";
// Newest first; the id settles two published on the same day.
const LIST_QUERY = "*[_type == $type] | order(date desc, _id asc)";

/**
 * Click-to-edit marks go on copy only, a field's English or Arabic. Ids, links,
 * layout names and search metadata stay clean: the code compares them, and a
 * hidden mark would break the comparison.
 */
export function shouldMark(path: readonly unknown[]): boolean {
  return (path.at(-1) === "en" || path.at(-1) === "ar") && !path.includes("seo");
}

function draftClient() {
  const token = process.env.SANITY_API_TOKEN;
  if (!token) throw new Error("Draft preview needs SANITY_API_TOKEN, a Viewer token");
  return client.withConfig({
    token,
    perspective: "drafts",
    stega: {
      enabled: true,
      studioUrl: "/studio",
      filter: (props) => shouldMark(props.sourcePath) && props.filterDefault(props),
    },
  });
}

/**
 * One document by id, in render shape. Throws when it is missing: a page
 * without its content is a failed build, never an empty page.
 */
export async function getDoc<T>(id: string, locale: Locale = DEFAULT_LOCALE): Promise<T> {
  const doc = (await inDraftMode())
    ? await draftClient().fetch<unknown>(QUERY, { id }, { cache: "no-store" })
    : await client.fetch<unknown>(
        QUERY,
        { id },
        { cache: "force-cache", next: { tags: [SANITY_TAG] } },
      );
  if (doc === null || doc === undefined) {
    throw new Error(`Sanity: no published document "${id}" in dataset "${dataset}"`);
  }
  return localize(doc, locale) as T;
}

/**
 * Every document of a type editors create (the articles), newest first, in
 * render shape. An empty list is a real answer: there may be none yet.
 */
export async function getDocs<T>(type: string, locale: Locale = DEFAULT_LOCALE): Promise<T[]> {
  const docs = (await inDraftMode())
    ? await draftClient().fetch<unknown[]>(LIST_QUERY, { type }, { cache: "no-store" })
    : await client.fetch<unknown[]>(
        LIST_QUERY,
        { type },
        { cache: "force-cache", next: { tags: [SANITY_TAG] } },
      );
  return (docs ?? []).map((doc) => localize(doc, locale) as T);
}
