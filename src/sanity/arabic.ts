// The Arabic beside every English (2.1.0), held in the Studio. Run on the
// Arabic half of each piece of copy, it refuses two things at publish:
//
// - English with no Arabic. A visitor on /ar would read English in its place.
// - English changed while its Arabic was not. The two would say different
//   things, and nobody reading only one would know. "Changed" is against the
//   published document, read through the Studio's own client.
//
// Plain functions, no import from "sanity" but its types, so Jest can run them.
import type { ValidationContext } from "sanity";
import { apiVersion } from "./env";

const filled = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== "";

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * What sits at a path in a document: a field by its name, a list item by its
 * index or its _key. Anything else (Sanity's ranges) finds nothing.
 */
export function valueAt(doc: unknown, path: readonly unknown[]): unknown {
  let node = doc;
  for (const step of path) {
    if (node === null || typeof node !== "object") return undefined;
    if (typeof step === "string" || typeof step === "number")
      node = (node as Record<string | number, unknown>)[step];
    else if (Array.isArray(node) && typeof (step as { _key?: unknown })?._key === "string")
      node = node.find(
        (item) => (item as { _key?: unknown })?._key === (step as { _key: string })._key,
      );
    else return undefined;
  }
  return node;
}

/**
 * The published document, one read shared by every field of a validation
 * pass. Five seconds is long enough to cover a pass and short enough that a
 * publish in another tab is seen at the next.
 */
const PUBLISHED_FRESH_MS = 5_000;
const published = new Map<string, { at: number; doc: Promise<unknown> }>();

function publishedDoc(context: ValidationContext): Promise<unknown> {
  const id = String(context.document?._id ?? "").replace(/^drafts\./, "");
  if (!id) return Promise.resolve(undefined);
  const hit = published.get(id);
  if (hit && Date.now() - hit.at < PUBLISHED_FRESH_MS) return hit.doc;
  const doc = context
    .getClient({ apiVersion })
    .fetch("*[_id == $id][0]", { id })
    .catch(() => undefined);
  published.set(id, { at: Date.now(), doc });
  return doc;
}

export const ARABIC_MISSING =
  "Add the Arabic: every piece of English has its Arabic beside it, or /ar shows the English.";
export const ARABIC_STALE =
  "The English changed, so the Arabic must change with it. Make the Arabic say the same, then publish.";

/** As a Sanity custom validator on a piece of copy's `ar`: true passes. */
export async function arabicRule(
  value: unknown,
  context: ValidationContext,
): Promise<true | string> {
  const english = (context.parent as { en?: unknown } | undefined)?.en;
  if (!filled(english)) return true;
  if (!filled(value)) return ARABIC_MISSING;
  const before = valueAt(await publishedDoc(context), (context.path ?? []).slice(0, -1)) as
    { en?: unknown; ar?: unknown } | undefined;
  if (before && filled(before.en) && !same(before.en, english) && same(before.ar, value)) {
    return ARABIC_STALE;
  }
  return true;
}
