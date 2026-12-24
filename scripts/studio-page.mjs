#!/usr/bin/env node
// Run after `sanity build public/studio` (package.json, "build:studio"): fixes
// the page Sanity's build writes for the Studio, which the Worker's assets
// serve at /studio (checklist 264).
//
// - Its remote bridge script goes. It ties a Studio into Sanity's dashboard,
//   which editing here does not use, and it would be the one third-party
//   script on this origin; the Studio's CSP refuses it anyway
//   (docs/project-guide.md, "The Studio's policy"). Sanity's build adds it to
//   every Studio and has no setting to leave it out. If the page no longer
//   has it as written here, the build fails, so a change in Sanity is read.
// - Its own Inter faces from studio-static.sanity.io go. Sanity UI's
//   stylesheet declares Inter from design-system-static.sanity.io, which the
//   embedded Studio used and the Studio's CSP allows; the page's second copy,
//   from a host the CSP does not name, only logged a refusal per face.
// - Its icon links get the base path: Sanity writes the icons to
//   /studio/static/ and links them at /static/, where nothing is.
//
// Then it checks what the page loads, its stylesheets and its manifest
// included, against the Studio's CSP in public/_headers, and fails the build
// on an origin the policy does not name, before it writes anything. A strip
// above that stops matching after a change in Sanity cannot pass quietly. What its scripts fetch once
// running, the policy refuses in the browser, where e2e/studio.spec.ts's
// console gate fails on it; their text names forty origins in links and
// examples, so it is not read here.
//
// Usage: node scripts/studio-page.mjs [--file <path>] [--headers <path>]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_FILE = "public/studio/index.html";
export const DEFAULT_HEADERS = "public/_headers";

const STUDIO_FONTS = /\s*@font-face\s*\{[^}]*studio-static\.sanity\.io[^}]*\}/g;

const BRIDGE =
  /<script src="https:\/\/core\.sanity-cdn\.com\/bridge\.js" async type="module" data-sanity-core><\/script>\n?/;

/** The page without the bridge script or the second Inter, its icons under /studio/static/. */
export function fixStudioPage(html) {
  if (!BRIDGE.test(html)) {
    throw new Error("No bridge script as expected in the Studio's page: read what Sanity changed.");
  }
  return html
    .replace(BRIDGE, "")
    .replace(STUDIO_FONTS, "")
    .replaceAll('href="/static/', 'href="/studio/static/');
}

/** The Studio's CSP in public/_headers, by directive. */
export function studioPolicy(headers) {
  const block = headers.split(/\n(?=\S)/).find((b) => b.startsWith("/studio/*"));
  const policy = block?.match(/^\s+Content-Security-Policy:\s*(\S.*)$/m)?.[1];
  if (!policy) throw new Error("No Content-Security-Policy for /studio/* in public/_headers.");
  return new Map(
    policy
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...sources]) => [name, sources]),
  );
}

const URL_IN_CSS = /url\(([^)]*)\)/g;
const FONT_FACE = /@font-face\s*\{[^}]*\}/g;
const IMPORT = /@import([^;]*);/g;
const unquote = (text) => text.trim().replace(/^["']|["']$/g, "");

function cssLoads(css) {
  const urls = (text, directive) =>
    [...text.matchAll(URL_IN_CSS)].map((m) => [directive, unquote(m[1])]);
  return [
    ...[...css.matchAll(IMPORT)].map((m) => {
      const [, quoted, bare] = m[1].match(/["']([^"']*)["']|url\(([^)"']*)\)/) ?? [];
      return ["style-src", quoted ?? bare ?? m[1].trim()];
    }),
    ...(css.match(FONT_FACE) ?? []).flatMap((face) => urls(face, "font-src")),
    ...urls(css.replace(FONT_FACE, "").replace(IMPORT, ""), "img-src"),
  ];
}

// A link's rel, by the directive that governs what it loads. A hint (preconnect,
// dns-prefetch) loads nothing; any other rel answers to default-src.
const RELS = {
  stylesheet: "style-src",
  icon: "img-src",
  "apple-touch-icon": "img-src",
  manifest: "manifest-src",
  modulepreload: "script-src",
};
const PRELOADS = { font: "font-src", style: "style-src", script: "script-src", image: "img-src" };
const HINTS = new Set(["preconnect", "dns-prefetch"]);

const own = (url) => !/^([a-z]+:|\/\/)/i.test(url);

/**
 * Every [directive, url] the page loads: its tags, its inline style, and what
 * its own stylesheets and manifest name, read through `read` (a path on this
 * origin to the file's text).
 */
export function studioLoads(html, read) {
  const loads = [];
  for (const [tag, name] of html.matchAll(/<(script|link|img)\b[^>]*>/g)) {
    const attr = (key) => tag.match(new RegExp(`\\s${key}="([^"]*)"`))?.[1];
    const url = attr(name === "link" ? "href" : "src");
    if (!url) continue;
    const rel = attr("rel") ?? "";
    if (name !== "link") loads.push([name === "img" ? "img-src" : "script-src", url]);
    else if (rel === "preload") loads.push([PRELOADS[attr("as")] ?? "default-src", url]);
    else if (!HINTS.has(rel)) loads.push([RELS[rel] ?? "default-src", url]);
    if (!own(url)) continue;
    if (rel === "stylesheet") loads.push(...cssLoads(read(url)));
    if (rel === "manifest") {
      for (const icon of JSON.parse(read(url)).icons ?? []) loads.push(["img-src", icon.src]);
    }
  }
  for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g))
    loads.push(...cssLoads(css));
  return loads;
}

function allows(policy, directive, url) {
  const sources = policy.get(directive) ?? policy.get("default-src") ?? [];
  if (own(url)) return sources.includes("'self'");
  const { protocol, host } = new URL(url, "https://self.invalid");
  return sources.some((source) => {
    if (source === protocol) return true;
    const m = source.match(/^([a-z]+:)\/\/(\*\.)?([^/]+)/);
    return m?.[1] === protocol && (m[2] ? host.endsWith(`.${m[3]}`) : host === m[3]);
  });
}

/** The loads the policy refuses, as "directive url". */
export function refused(policy, loads) {
  return loads.filter(([d, url]) => !allows(policy, d, url)).map(([d, url]) => `${d} ${url}`);
}

function main() {
  const argv = process.argv.slice(2);
  let file = DEFAULT_FILE;
  let headers = DEFAULT_HEADERS;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--file") file = argv[(i += 1)] ?? "";
    else if (argv[i] === "--headers") headers = argv[(i += 1)] ?? "";
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  const page = fixStudioPage(readFileSync(file, "utf8"));
  // The page is at /studio/; its files under it, as on the Worker's assets.
  const read = (url) => readFileSync(join(dirname(file), url.replace(/^\/studio\//, "")), "utf8");
  const bad = refused(studioPolicy(readFileSync(headers, "utf8")), studioLoads(page, read));
  if (bad.length > 0) {
    throw new Error(`The Studio loads from origins its CSP refuses:\n${bad.join("\n")}`);
  }
  writeFileSync(file, page);
  console.log(`Studio page fixed: ${file}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
