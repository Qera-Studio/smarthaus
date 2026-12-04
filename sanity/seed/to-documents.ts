// Turns seed content (the render shape the components take) into Sanity
// documents, guided by the Studio's own schema: copy is wrapped as { en },
// pictures become uploads, array items get keys. The inverse of
// src/sanity/localize.ts, and src/sanity/__tests__/seed.test.ts holds the two
// to each other, so the schema, the seed and the components cannot drift.
//
// Strict both ways: a seed value with no field to hold it, or a required field
// with no value, throws, naming the path.
//
// Arabic (2.1.0) comes beside it as one map per document, from each piece of
// copy's path to its Arabic (sanity/seed/ar/): the English seed stays the one
// source of the document's shape, its ids, links and numbers, and the Arabic
// fills only the copy. A path the map lacks, or one it has that is not copy,
// throws, so the two cannot drift.
import path from "node:path";
import { schemaTypes } from "../../src/sanity/schema";
import type { SchemaField } from "../../src/sanity/schema/primitives";
import type { Picture } from "../../src/sanity/localize";

const PUBLIC_DIR = path.resolve(__dirname, "../../public");
const byName = new Map(schemaTypes.map((t) => [t.name, t] as const));
const SCALARS = new Set(["string", "text", "boolean", "number", "url", "date", "datetime"]);

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function fail(at: string, message: string): never {
  throw new Error(`seed ${at}: ${message}`);
}

/**
 * The Arabic for a piece of copy, given its path and its English. Undefined
 * leaves the copy English only, as every document was before 2.1.0.
 */
export type Arabic = (at: string, en: unknown) => unknown;
const englishOnly: Arabic = () => undefined;

/** Copy as Sanity stores it: the English, and the Arabic beside it when there is one. */
function copy(type: string, en: Json, ar: unknown): Json {
  return ar === undefined ? { _type: type, en } : { _type: type, en, ar: ar as Json };
}

function isRequired(field: SchemaField): boolean {
  if (!field.validation) return false;
  let required = false;
  const rule = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === "required") required = true;
        return () => rule;
      },
    },
  );
  field.validation(rule as never);
  return required;
}

function objectFields(field: SchemaField): SchemaField[] | null {
  if (field.fields && field.type !== "image") return field.fields;
  const named = byName.get(field.type);
  if (named?.fields && named.type === "object") return named.fields;
  return null;
}

function convertObject(
  fields: SchemaField[],
  value: unknown,
  at: string,
  ar: Arabic,
): Record<string, Json> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    fail(at, "expected an object");
  }
  const source = value as Record<string, unknown>;
  const known = new Set(fields.map((f) => f.name));
  for (const key of Object.keys(source)) {
    if (!known.has(key)) fail(`${at}.${key}`, "no schema field holds this value");
  }
  const out: Record<string, Json> = {};
  for (const field of fields) {
    const converted = convert(field, source[field.name], `${at}.${field.name}`, ar);
    if (converted !== undefined) out[field.name] = converted;
  }
  return out;
}

function picture(value: unknown, at: string, ar: Arabic): Json {
  const p = value as Partial<Picture>;
  if (typeof p?.src !== "string" || !p.src.startsWith("/"))
    fail(at, "a picture needs a public path");
  const out: Record<string, Json> = {
    _type: "figure",
    _sanityAsset: `image@file://${path.join(PUBLIC_DIR, p.src)}`,
  };
  if (p.alt) out.alt = copy("localeString", p.alt, ar(`${at}.alt`, p.alt));
  if (p.stock) out.stock = true;
  return out;
}

export function convert(
  field: SchemaField,
  value: unknown,
  at: string,
  ar: Arabic = englishOnly,
): Json | undefined {
  if (value === undefined || value === null) {
    if (isRequired(field)) fail(at, "required, and the seed has no value");
    return undefined;
  }
  const { type } = field;

  if (type === "localeString" || type === "localeText") {
    if (typeof value !== "string") fail(at, "copy must be a string");
    return copy(type, value, ar(at, value));
  }
  if (type === "figure") return picture(value, at, ar);
  // Rich text is stored as it is written: the seed already holds Portable
  // Text, keys and all, so it is wrapped, not walked.
  if (type === "localeBlocks") {
    if (!Array.isArray(value)) fail(at, "rich text must be a list of blocks");
    return copy(type, value as Json[], ar(at, value));
  }
  // An article's text, likewise, except that its pictures are uploads. Its
  // Arabic is a whole text of its own; a picture in it is named by its _key
  // and is the English text's picture, description and caption in both
  // languages, so the two texts can never show different pictures.
  if (type === "localeArticle") {
    if (!Array.isArray(value)) fail(at, "an article's text must be a list of blocks");
    const english = (value as Record<string, unknown>[]).map((node, i): Json => {
      if (node._type !== "articleImage") return node as Json;
      const where = `${at}[${i}]`;
      return {
        _type: "articleImage",
        _key: node._key as string,
        image: picture(node.image, `${where}.image`, ar),
        ...(typeof node.caption === "string"
          ? {
              caption: copy("localeString", node.caption, ar(`${where}.caption`, node.caption)),
            }
          : {}),
      };
    });
    const arabic = ar(at, value);
    if (arabic === undefined) return { _type: type, en: english };
    if (!Array.isArray(arabic)) fail(at, "an article's Arabic must be a list of blocks");
    const pictures = new Map(
      english.flatMap((node) => {
        const n = node as Record<string, Json>;
        return n._type === "articleImage" ? [[n._key, node] as const] : [];
      }),
    );
    const translated = (arabic as Record<string, unknown>[]).map((node, i): Json => {
      if (node._type !== "articleImage") return node as Json;
      const same = pictures.get(node._key as string);
      if (!same) fail(`${at}[${i}]`, "a picture in the Arabic that the English text does not have");
      pictures.delete(node._key as string);
      return same;
    });
    if (pictures.size) fail(at, `the Arabic leaves out ${[...pictures.keys()].join(", ")}`);
    return { _type: type, en: english, ar: translated };
  }
  if (SCALARS.has(type)) {
    if (typeof value === "object") fail(at, `expected a ${type}`);
    return value as Json;
  }
  if (type === "array") {
    if (!Array.isArray(value)) fail(at, "expected a list");
    const member = field.of?.[0];
    if (!member) fail(at, "array field has no member type");
    return value.map((item, i) => {
      const converted = convert(member, item, `${at}[${i}]`, ar);
      if (converted === null || typeof converted !== "object" || Array.isArray(converted)) {
        return converted as Json;
      }
      const id = (item as { id?: unknown }).id;
      return {
        _key: typeof id === "string" ? id : `k${i}`,
        ...(converted._type ? {} : { _type: member.name }),
        ...converted,
      } as Json;
    });
  }

  const fields = objectFields(field);
  if (!fields) fail(at, `unknown field type "${type}"`);
  const converted = convertObject(fields, value, at, ar);
  return byName.has(type) ? { _type: type, ...converted } : converted;
}

export type SeedEntry = { id: string; type: string; value: unknown };

/** A document's Arabic: each piece of copy's path, from the document, to its Arabic. */
export type ArabicCopy = Readonly<Record<string, unknown>>;

/**
 * One Sanity document, ready for `sanity dataset import`. With its Arabic,
 * every piece of copy must have one and the map nothing else.
 */
export function toDocument(
  { id, type, value }: SeedEntry,
  arabic?: ArabicCopy,
): Record<string, Json> {
  const schema = byName.get(type);
  if (!schema || schema.type !== "document") fail(id, `"${type}" is not a document type`);
  if (!arabic)
    return { _id: id, _type: type, ...convertObject(schema.fields!, value, id, englishOnly) };
  const used = new Set<string>();
  const ar: Arabic = (at) => {
    const key = at.slice(id.length + 1);
    const found = arabic[key];
    if (typeof found !== "string" && !Array.isArray(found)) fail(at, "no Arabic for this copy");
    if (typeof found === "string" && !found.trim()) fail(at, "the Arabic is empty");
    used.add(key);
    return found;
  };
  const doc = { _id: id, _type: type, ...convertObject(schema.fields!, value, id, ar) };
  for (const key of Object.keys(arabic))
    if (!used.has(key)) fail(`${id}.${key}`, "Arabic for no copy");
  return doc;
}

/** Every piece of copy in a document, by its path from the document, with its English. */
export function copyOf({ id, type, value }: SeedEntry): Record<string, unknown> {
  const schema = byName.get(type);
  if (!schema || schema.type !== "document") fail(id, `"${type}" is not a document type`);
  const found: Record<string, unknown> = {};
  convertObject(schema.fields!, value, id, (at, en) => {
    found[at.slice(id.length + 1)] = en;
    return undefined;
  });
  return found;
}
