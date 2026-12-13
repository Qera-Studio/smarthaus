#!/usr/bin/env node
// The CSS budget, measured from the build. The figure is the owned-facts
// register's ("CSS budget", owned by the Performance System), which nothing
// checked until 2026-12-04; src/__tests__/docs-consistency.test.ts fails if
// this copy and the register's part.
//
// What is counted: every page Next prerendered (.next/server/app/**/*.html),
// the stylesheets its HTML links, each gzipped as a server sends it. The
// register says "site-wide", so both readings are held: each page's CSS, what
// a visitor to it pays, and the site's, every stylesheet any page links,
// counted once. The second is the tighter (39.6KB of 40 on 2026-12-04).
//
// Usage, after `pnpm build`: node scripts/css-budget.mjs [--root <dir>]
// Exits 1 when a page or the site is over the budget, or when no page links a
// stylesheet
// (a build this cannot read would otherwise pass in silence).

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

/** The register's CSS budget: under 40KB gzipped. */
export const BUDGET_GZIP_BYTES = 40 * 1024;

/** The stylesheets a page's HTML links, once each, in order. */
export function stylesheets(html) {
  const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)]
    .map(([tag]) => tag.match(/href="(\/_next\/static\/[^"]+\.css)"/)?.[1])
    .filter(Boolean);
  return [...new Set(hrefs)];
}

/** Every prerendered page under a directory, as paths. */
export function pages(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pages(path);
    return entry.name.endsWith(".html") ? [path] : [];
  });
}

/** A file's gzipped size, at the level a server compresses at. */
export function gzipped(bytes) {
  return gzipSync(bytes, { level: 6 }).length;
}

/**
 * Each page's CSS against the budget. `read` returns a static file's bytes by
 * its /_next/static path, so tests can measure without a build.
 */
export function measure(pageFiles, readPage, read) {
  const sizes = new Map();
  const size = (href) => {
    if (!sizes.has(href)) sizes.set(href, gzipped(read(href)));
    return sizes.get(href);
  };
  const rows = pageFiles.map((file) => {
    const hrefs = stylesheets(readPage(file));
    const bytes = hrefs.reduce((sum, href) => sum + size(href), 0);
    return { file, files: hrefs.length, bytes, over: bytes > BUDGET_GZIP_BYTES };
  });
  const site = [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0);
  return { rows, site, siteOver: site > BUDGET_GZIP_BYTES };
}

function main() {
  const at = process.argv.indexOf("--root");
  const root = at > 0 ? process.argv[at + 1] : process.cwd();
  const app = join(root, ".next", "server", "app");
  const { rows, site, siteOver } = measure(
    pages(app),
    (file) => readFileSync(file, "utf8"),
    (href) => readFileSync(join(root, ".next", href.replace(/^\/_next\//, ""))),
  );
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)}KB`;
  for (const row of rows.toSorted((a, b) => b.bytes - a.bytes)) {
    const mark = row.over ? "OVER" : "ok";
    console.log(`${mark.padEnd(4)} ${kb(row.bytes).padStart(8)}  ${relative(app, row.file)}`);
  }
  console.log(`${siteOver ? "OVER" : "ok  "} ${kb(site).padStart(8)}  the site, every file once`);
  console.log(
    `budget: under ${kb(BUDGET_GZIP_BYTES)} gzipped, a page and the site (owned-facts register)`,
  );
  if (!rows.some((row) => row.files > 0)) {
    console.error("no prerendered page links a stylesheet: is this a build?");
    process.exit(1);
  }
  if (siteOver || rows.some((row) => row.over)) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
