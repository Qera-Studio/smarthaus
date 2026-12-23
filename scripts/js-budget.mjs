#!/usr/bin/env node
// The first-load JS budget, held raw, measured from the build. The figure is
// lighthouserc.json's `resource-summary:script:size`, read from there, but
// Lighthouse compares it with the bytes transferred, compressed, so a page
// could pass it at three times the size it names. This holds every page to it
// in raw bytes, as CLAUDE.md states it.
//
// A page's first-load JS is every chunk its HTML names, in a script tag or the
// inline flight data, each once. A noModule script (Next's polyfills) is left
// out, since no browser that runs modules fetches it, and a dynamic import is
// named nowhere in the HTML, so it stays outside the budget, as it should.
//
// Usage, after `pnpm build`: node scripts/js-budget.mjs [--root <dir>]
// Exits 1 when a page is over the budget, or when no page names a chunk (a
// build this cannot read would otherwise pass in silence).

import { readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { pages } from "./css-budget.mjs";

const CHUNK = /static\/chunks\/([\w.-]+\.js)/g;

/** The raw bytes lighthouserc.json allows a page's scripts. */
export function budget(lighthouserc) {
  const found = lighthouserc.ci.assert.assertMatrix
    .map((group) => group.assertions["resource-summary:script:size"])
    .filter(Boolean);
  if (found.length !== 1) throw new Error("lighthouserc.json names the script budget once");
  return found[0][1].maxNumericValue;
}

/** The chunks a page's HTML names, once each, less those only a noModule script loads. */
export function chunks(html) {
  const noModule = new Set(
    [...html.matchAll(/<script\b[^>]*\bnomodule\b[^>]*>/gi)].flatMap(([tag]) =>
      [...tag.matchAll(CHUNK)].map((m) => m[1]),
    ),
  );
  return [...new Set([...html.matchAll(CHUNK)].map((m) => m[1]))].filter(
    (name) => !noModule.has(name),
  );
}

/**
 * Each page's chunks against `limit`. `sizeOf` returns a chunk's raw size by
 * its name, so tests can measure without a build.
 */
export function measure(pageFiles, readPage, sizeOf, limit) {
  const sizes = new Map();
  const size = (name) => {
    if (!sizes.has(name)) sizes.set(name, sizeOf(name));
    return sizes.get(name);
  };
  return pageFiles.map((file) => {
    const names = chunks(readPage(file));
    const bytes = names.reduce((sum, name) => sum + size(name), 0);
    return { file, files: names.length, bytes, over: bytes > limit };
  });
}

function main() {
  const at = process.argv.indexOf("--root");
  const root = at > 0 ? process.argv[at + 1] : process.cwd();
  const app = join(root, ".next", "server", "app");
  const limit = budget(JSON.parse(readFileSync(join(root, "lighthouserc.json"), "utf8")));
  const rows = measure(
    pages(app),
    (file) => readFileSync(file, "utf8"),
    (name) => statSync(join(root, ".next", "static", "chunks", name)).size,
    limit,
  );
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)}KB`;
  for (const row of rows.toSorted((a, b) => b.bytes - a.bytes)) {
    const mark = row.over ? "OVER" : "ok";
    console.log(`${mark.padEnd(4)} ${kb(row.bytes).padStart(8)}  ${relative(app, row.file)}`);
  }
  console.log(`budget: ${kb(limit)} raw a page (lighthouserc.json, resource-summary:script:size)`);
  if (!rows.some((row) => row.files > 0)) {
    console.error("no prerendered page names a chunk: is this a build?");
    process.exit(1);
  }
  if (rows.some((row) => row.over)) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
