#!/usr/bin/env node
// The Arabic, into production (2.1.0). Production's English is the Studio's
// since 2026-11-11, so the seed is never imported there (docs/project-guide.md, "The
// seed"); this writes only the `ar` of each field, and only where production's
// English is still the English the Arabic was translated from. A field an
// editor has changed since is listed instead, to be translated again: its seed
// Arabic would say something the page no longer does.
//
// Usage, after `pnpm sanity:seed` (it reads sanity/seed/out/seed.ndjson):
//   node scripts/arabic-to-production.mjs           a dry run: reads production,
//                                                   writes the transaction to
//                                                   sanity/seed/out/arabic-production.json
//                                                   and prints what it would do
//   SANITY_WRITE_TOKEN=… node scripts/arabic-to-production.mjs --apply
//                                                   sends that transaction
//
// Only when Shivanshu says so, as every production write (AGENTS.md). It is
// one transaction, each document pinned to the revision the dry run read, so
// an edit made in between fails the whole of it rather than being overwritten;
// it refuses to run while any of the documents has a draft open. The token is
// read from the environment and never printed.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT = "nqc5m5ls";
const API = `https://${PROJECT}.api.sanity.io/v2025-01-01`;
const OUT = join("sanity", "seed", "out");

/** A field held in both languages: `{ _type: "localeString", en, ar }` and its kin. */
const isLocale = (node) =>
  node !== null && typeof node === "object" && !Array.isArray(node) && "en" in node;

const filled = (value) =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim() !== "";

/**
 * Fields two copies of the same English may differ in: where a picture's file
 * is, which the seed and production hold differently, and the Arabic of a
 * field inside the English (a picture's alt in an article), which this fills.
 */
const IGNORED = new Set(["_key", "asset", "_sanityAsset", "crop", "hotspot", "ar"]);

/**
 * A value as text, in a form two copies of the same words share: no `_key`s,
 * no file references, fields in one order (the Studio stores a block's fields
 * in another order than the seed writes them), no empty spans (the Studio
 * puts one before a heading's anchor), and no Arabic.
 */
export const plain = (value) =>
  JSON.stringify(value, (key, child) => {
    if (IGNORED.has(key)) return undefined;
    if (key === "children" && Array.isArray(child))
      return child.filter((span) => !(span?._type === "span" && span.text === ""));
    if (child && typeof child === "object" && !Array.isArray(child))
      return Object.fromEntries(Object.entries(child).sort(([a], [b]) => a.localeCompare(b)));
    return child;
  });

/**
 * The seed's pictures name a local file (`_sanityAsset`), which only the
 * import understands: written through the API it would be a picture with no
 * file. Each takes the asset of the picture in the same place in production's
 * English instead. Null when the two do not have the same number of pictures.
 */
export function withProductionAssets(ar, en) {
  const own = [];
  (function find(node) {
    if (node && typeof node === "object") {
      if (node.asset) own.push(node);
      Object.values(node).forEach(find);
    }
  })(en);
  let used = 0;
  const out = JSON.parse(JSON.stringify(ar), (key, value) => {
    if (!value || typeof value !== "object" || !("_sanityAsset" in value)) return value;
    const twin = own[used++];
    if (!twin) return value;
    const rest = { ...value };
    delete rest._sanityAsset;
    const { asset, crop, hotspot } = twin;
    return { ...rest, asset, ...(crop ? { crop } : {}), ...(hotspot ? { hotspot } : {}) };
  });
  return used === own.length && !JSON.stringify(out).includes("_sanityAsset") ? out : null;
}

/**
 * What to set on one production document, from its seed twin. `set` maps a
 * Sanity patch path to the Arabic; `changed` lists the fields whose English
 * moved on, and `added` those production has and the seed does not. A field
 * whose place moved (an array's keys renumbered in the Studio) is found by its
 * English instead: the same words in one document take the same Arabic.
 */
export function arabicPatches(production, seed) {
  /** @type {{ set: Record<string, unknown>, changed: string[], added: string[], done: number }} */
  const result = { set: {}, changed: [], added: [], done: 0 };
  const byText = new Map();
  (function collect(node) {
    if (isLocale(node)) {
      if (filled(node.ar)) byText.set(plain(node.en), node.ar);
    } else if (node && typeof node === "object") Object.values(node).forEach(collect);
  })(seed);
  walk(production, seed, "", result, byText);
  return result;
}

function walk(prod, seed, path, result, byText) {
  if (isLocale(prod)) {
    if (!filled(prod.en)) return;
    if (filled(prod.ar)) {
      result.done++;
      return;
    }
    const ar =
      isLocale(seed) && filled(seed.ar) && plain(prod.en) === plain(seed.en)
        ? seed.ar
        : byText.get(plain(prod.en));
    const resolved = ar === undefined ? null : withProductionAssets(ar, prod.en);
    if (resolved !== null) result.set[`${path}.ar`] = resolved;
    else (isLocale(seed) ? result.changed : result.added).push(path);
    // A field inside the English, as a picture's alt in an article, needs its
    // Arabic too: the Studio will not publish English without it.
    if (typeof prod.en === "object") walk(prod.en, seed?.en, `${path}.en`, result, byText);
    return;
  }
  if (Array.isArray(prod)) {
    prod.forEach((item, index) => {
      const key = item?._key;
      const twin = key
        ? seed?.find?.((other) => other?._key === key)
        : Array.isArray(seed)
          ? seed[index]
          : undefined;
      walk(item, twin, key ? `${path}[_key=="${key}"]` : `${path}[${index}]`, result, byText);
    });
    return;
  }
  if (prod !== null && typeof prod === "object") {
    for (const [name, child] of Object.entries(prod)) {
      if (!name.startsWith("_"))
        walk(child, seed?.[name], path ? `${path}.${name}` : name, result, byText);
    }
  }
}

/** One transaction: a patch per document with something to set, pinned to its revision. */
export function transaction(documents) {
  return documents
    .filter(({ patches }) => Object.keys(patches.set).length > 0)
    .map(({ production, patches }) => ({
      patch: { id: production._id, ifRevisionID: production._rev, set: patches.set },
    }));
}

async function query(groq, params = {}) {
  const url = new URL(`${API}/data/query/production`);
  url.searchParams.set("query", groq);
  for (const [name, value] of Object.entries(params))
    url.searchParams.set(`$${name}`, JSON.stringify(value));
  const response = await fetch(url);
  if (!response.ok) throw new Error(`query failed: ${response.status}`);
  return (await response.json()).result;
}

async function main() {
  const seed = readFileSync(join(OUT, "seed.ndjson"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const ids = seed.map((doc) => doc._id);
  const drafts = await query(`*[_id in $drafts]._id`, { drafts: ids.map((id) => `drafts.${id}`) });
  if (drafts.length > 0) {
    console.error(`a draft is open, so nothing is written: ${drafts.join(", ")}`);
    process.exit(1);
  }
  const live = new Map((await query(`*[_id in $ids]`, { ids })).map((doc) => [doc._id, doc]));

  const documents = [];
  for (const doc of seed) {
    const production = live.get(doc._id);
    if (!production) {
      console.log(`missing  ${doc._id}: not in production, so not this script's`);
      continue;
    }
    const patches = arabicPatches(production, doc);
    documents.push({ production, patches });
    const count = Object.keys(patches.set).length;
    console.log(
      `${doc._id.padEnd(26)} set ${String(count).padStart(4)}  already ${String(patches.done).padStart(4)}  changed ${patches.changed.length}  added ${patches.added.length}`,
    );
    for (const path of [...patches.changed, ...patches.added])
      console.log(`    to translate: ${path}`);
  }
  const mutations = transaction(documents);
  writeFileSync(join(OUT, "arabic-production.json"), JSON.stringify({ mutations }, null, 2));
  console.log(
    `${mutations.length} documents to patch; transaction in ${OUT}/arabic-production.json`,
  );

  if (!process.argv.includes("--apply")) return;
  const token = process.env.SANITY_WRITE_TOKEN;
  if (!token) {
    console.error("--apply needs SANITY_WRITE_TOKEN, a token with write access to production");
    process.exit(1);
  }
  const response = await fetch(`${API}/data/mutate/production?returnIds=true`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ mutations }),
  });
  const body = await response.json();
  if (!response.ok) {
    console.error(`refused, nothing written: ${response.status} ${body?.error?.description ?? ""}`);
    process.exit(1);
  }
  console.log(`written: transaction ${body.transactionId}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
