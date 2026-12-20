#!/usr/bin/env node
// Writes public/third-party-notices.txt (checklist 101, Legal System §16): the
// licence texts of the code and fonts the site sends to a browser. The
// production build strips every licence comment from the chunks, so this file
// is where the notices travel instead.
//
// What reaches the browser: the dependency trees of BROWSER_ROOTS (the site's
// own pages, and the Studio at /studio), read from node_modules through each
// package's `dependencies`. Optional and peer dependencies are left out: the
// first are native build tools, the second are roots already.
// ponytail: a package's whole tree is listed, server-only parts included; read
// the client chunks instead if the file ever has to be exact.
//
// Fonts are not in node_modules: they are in src/fonts/ (row 199), with their
// OFL texts beside them, as google/fonts publishes them. SPDX's texts of MIT,
// ISC and Apache-2.0 are kept beside this script, for packages that ship no
// licence file: each licence asks for a copy of its text, and a link is not a
// copy.
//
// Usage: node scripts/third-party-notices.mjs [--check]
//   --check  write nothing; exit 1 if the file differs from what would be made

import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const BROWSER_ROOTS = [
  "lucide-react",
  "next",
  "next-sanity",
  "react",
  "react-dom",
  "sanity",
  "styled-components",
];

const HERE = path.dirname(fileURLToPath(import.meta.url));

const FONT_DIR = path.join(HERE, "..", "src", "fonts");

export const FONTS = [
  { name: "Manrope", file: path.join(FONT_DIR, "manrope-OFL.txt") },
  { name: "Readex Pro", file: path.join(FONT_DIR, "readex-pro-OFL.txt") },
];

export const OUTPUT = "public/third-party-notices.txt";

/** Licences whose standard text is kept here, and those with no text to give. */
export const STANDARD_TEXTS = ["MIT", "ISC", "Apache-2.0"];
export const NO_TEXT = ["Public Domain"];

const LICENCE_FILE = /^(licen[cs]e|copying)([.-]|$)/i;
const NOTICE_FILE = /^notice([.-]|$)/i;

/** The real directory Node would load `name` from, looking up from `fromDir`. */
export function resolvePackage(name, fromDir) {
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (existsSync(path.join(candidate, "package.json"))) return realpathSync(candidate);
    if (path.dirname(dir) === dir) return null;
  }
}

/**
 * Every package in the roots' trees, once each by name and version, sorted. A
 * root that is missing is an error. A dependency that is missing is skipped:
 * the lockfile left it out (styled-components names css-to-react-native, for
 * React Native only), so it is in no bundle either.
 */
export function collect(roots, rootDir) {
  const found = new Map();
  const queue = roots.map((name) => [name, rootDir]);
  while (queue.length > 0) {
    const [name, from] = queue.shift();
    const dir = resolvePackage(name, from);
    if (dir === null) {
      if (from === rootDir) throw new Error(`${name} is not installed`);
      continue;
    }
    const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
    const key = `${pkg.name}@${pkg.version}`;
    if (found.has(key)) continue;
    const author = authorName(pkg.author);
    found.set(key, {
      name: pkg.name,
      version: pkg.version,
      license: licenceName(pkg),
      author,
      dir,
    });
    for (const dep of Object.keys(pkg.dependencies ?? {})) queue.push([dep, dir]);
  }
  return [...found.values()].sort((a, b) =>
    a.name === b.name ? a.version.localeCompare(b.version) : a.name.localeCompare(b.name),
  );
}

function licenceName(pkg) {
  if (typeof pkg.license === "string") return pkg.license;
  if (pkg.license?.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l.type ?? l).join(" OR ");
  return "UNKNOWN";
}

/**
 * The package's own licence file, with its NOTICE file after it when it ships
 * one (Apache-2.0 §4(d) asks for both), trimmed; null when it ships neither.
 */
export function licenceText(dir) {
  const names = readdirSync(dir).sort();
  const files = [LICENCE_FILE, NOTICE_FILE]
    .map((re) => names.find((f) => re.test(f)))
    .filter(Boolean);
  if (files.length === 0) return null;
  const read = (f) => readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n").trim();
  return files.map(read).join("\n\n");
}

/** The name in package.json's author, without its email or address; or null. */
export function authorName(author) {
  const raw = typeof author === "string" ? author : author?.name;
  return raw?.replace(/<[^>]*>|\([^)]*\)/g, "").trim() || null;
}

/**
 * SPDX's text of the package's licence, for a package that ships no licence
 * file, its copyright line holding the package's author and never a year it
 * does not give; null for a licence whose text is not kept here.
 */
export function standardText(p) {
  if (!STANDARD_TEXTS.includes(p.license)) return null;
  const text = readFileSync(path.join(HERE, "notices", `${p.license}.txt`), "utf8").trim();
  return text.replace(
    /^Copyright .*<year>.*$/m,
    `Copyright (c) ${p.author ?? `the ${p.name} authors`}`,
  );
}

const RULE = "=".repeat(72);
const heading = (title) => ["", RULE, title, RULE];

export function render(packages, fonts) {
  const groups = new Map();
  const bare = [];
  for (const p of packages) {
    const id = `${p.name}@${p.version}`;
    const text = licenceText(p.dir) ?? standardText(p);
    if (text === null) bare.push(`${id} (${p.license})`);
    else groups.set(text, [...(groups.get(text) ?? []), id]);
  }
  const out = [
    "Third-party notices for smarthaus.ae",
    "",
    "Everything the site sends to your browser is among the fonts, icons and",
    "packages below; the list is generous, and some packages here run only on",
    "the server or in the editors' tools. Each is used under the licence that",
    "follows its name, and packages that share an identical licence text are",
    "listed together above it.",
    ...heading("Fonts"),
  ];
  for (const font of fonts) {
    out.push(
      "",
      `${font.name} (SIL Open Font License 1.1)`,
      "",
      readFileSync(font.file, "utf8").trim(),
    );
  }
  out.push(
    ...heading("Icons"),
    "",
    "Lucide (ISC): the icons in the pages, and the SVG files under /about/icons/",
    "and /hero/hardware/icons/, are Lucide's drawings. Its licence is the one",
    "listed with lucide-react below.",
    ...heading("Packages"),
  );
  for (const [text, ids] of groups) out.push("", ids.join(", "), "", text, "", "-".repeat(72));
  if (bare.length > 0) {
    out.push(
      "",
      "These packages ship no licence file, and the licence they name has no",
      "text to give:",
      "",
      ...bare,
    );
  }
  return `${out.join("\n")}\n`;
}

export function build(rootDir) {
  return render(collect(BROWSER_ROOTS, rootDir), FONTS);
}

function main() {
  const argv = process.argv.slice(2);
  const check = argv.includes("--check");
  const unknown = argv.filter((a) => a !== "--check");
  if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(" ")}`);
  const root = process.cwd();
  const text = build(root);
  const file = path.join(root, OUTPUT);
  if (check) {
    const same = existsSync(file) && readFileSync(file, "utf8") === text;
    process.stdout.write(
      same
        ? "Notices PASS: up to date.\n"
        : `Notices FAIL: run \`pnpm notices\` to rewrite ${OUTPUT}.\n`,
    );
    if (!same) process.exitCode = 1;
    return;
  }
  writeFileSync(file, text);
  process.stdout.write(`Wrote ${OUTPUT}.\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  }
}
