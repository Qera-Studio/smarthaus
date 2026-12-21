// Turns a Sanity document into the shape the components render: copy as plain
// strings in one language, pictures as { src, width, height, alt }, and
// Sanity's own bookkeeping (_type, _key, _rev) gone. One generic walk instead
// of a GROQ projection per field, so a new field needs no query change.
//
// Arabic (2.1.0) is required wherever English is, at publish (schema). A field
// still without it, as every document was before the Arabic was imported,
// falls back to its English rather than rendering empty.
import type { Locale } from "../lib/locale";
import { dataset, projectId } from "./env";

export type Picture = {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Set while the picture is licensed stock standing in for our own work. */
  stock?: true;
};

const ASSET_ID = /^image-([0-9a-f]+)-(\d+)x(\d+)-([a-z0-9]+)$/;

/**
 * The CDN URL and size of an image, read from its asset id, which Sanity
 * builds as image-<hash>-<width>x<height>-<format>. No second query.
 */
export function pictureFromRef(ref: string): Omit<Picture, "alt" | "stock"> {
  const m = ref.match(ASSET_ID);
  if (!m) throw new Error(`Sanity: "${ref}" is not an image asset id`);
  const [, hash, width, height, format] = m;
  return {
    src: `https://cdn.sanity.io/images/${projectId}/${dataset}/${hash}-${width}x${height}.${format}`,
    width: Number(width),
    height: Number(height),
  };
}

type Node = { [key: string]: unknown; _type?: string };

/**
 * The pictures a page can do without. The Studio's Remove takes the image out
 * and leaves its words behind, so one with nothing uploaded was taken away: it
 * is left out here, where a picture the page needs still throws.
 */
const OPTIONAL_PICTURES = new Set(["secondImage"]);
const wasRemoved = (key: string, value: unknown) =>
  OPTIONAL_PICTURES.has(key) && !(value as { asset?: { _ref?: string } } | null)?.asset?._ref;

/** A field's copy in a language, or its English while the Arabic is missing. */
function inLocale(node: Node, locale: Locale): unknown {
  const own = node[locale];
  const filled = Array.isArray(own) ? own.length > 0 : typeof own === "string" && own !== "";
  return filled ? own : node.en;
}

export function localize(value: unknown, locale: Locale = "en"): unknown {
  if (Array.isArray(value)) return value.map((item) => localize(item, locale));
  if (value === null || typeof value !== "object") return value;
  const node = value as Node;

  switch (node._type) {
    case "localeString":
    case "localeText":
      return inLocale(node, locale) ?? "";
    // Rich text is handed over untouched: its renderer needs _type and _key.
    case "localeBlocks":
      return inLocale(node, locale) ?? [];
    // An article's text is handed over the same way, with each picture in it
    // turned into what the page draws: its description and caption in the
    // page's language, whichever text it sits in.
    case "localeArticle":
      return ((inLocale(node, locale) as Node[] | undefined) ?? []).map((child) =>
        child._type === "articleImage"
          ? {
              _type: child._type,
              _key: child._key,
              image: localize(child.image, locale),
              ...(child.caption ? { caption: localize(child.caption, locale) } : {}),
            }
          : child,
      );
    case "figure": {
      const asset = node.asset as { _ref?: string } | undefined;
      if (!asset?._ref) throw new Error("Sanity: a picture has no image uploaded");
      const picture = { ...pictureFromRef(asset._ref), alt: localize(node.alt ?? "", locale) };
      return node.stock ? { ...picture, stock: true } : picture;
    }
  }

  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(node)) {
    if (key === "_updatedAt") out.updatedAt = child;
    else if (!key.startsWith("_") && !wasRemoved(key, child)) out[key] = localize(child, locale);
  }
  return out;
}
