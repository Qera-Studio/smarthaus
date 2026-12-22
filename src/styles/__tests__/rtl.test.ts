import { compile } from "sass";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Right to left (2.1.0). A translate along x, or a transform-origin, gradient or background at a
 * side, has no logical form and points the wrong way in Arabic (the consent switch's knob slid
 * off its track), unless it multiplies by --inline-sign. This finds any that does not.
 */

const SRC = join(process.cwd(), "src");

// Physical on purpose: the hero's loops are pinned to ltr so they have no seam in either language.
const EXEMPT: Readonly<Record<string, string>> = {
  "components/HomeHero/HomeHero.module.scss": "the strip and marks are pinned to ltr",
};

const sheets = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sheets(path);
    // Finder duplicates ("name 2.module.scss") are not the project's.
    return entry.name.endsWith(".scss") &&
      !entry.name.startsWith("_") &&
      !/ \d+(\.module)?\.scss$/.test(entry.name)
      ? [path]
      : [];
  });

/** Every physical direction in compiled CSS that the sign does not turn. */
function physical(css: string): string[] {
  const found: string[] = [];
  for (const [, value] of css.matchAll(/(?:^|[;{\s])translate:\s*([^;}]+)/g)) {
    const x = value!.trim().split(/\s+/)[0]!;
    if (!/^(0|none|0px|0%)$/.test(x) && !value!.includes("--inline-sign"))
      found.push(`translate: ${value!.trim()}`);
  }
  for (const [declaration, value] of css.matchAll(/transform-origin:\s*([^;}]*)/g)) {
    // A side by name, or by 0 or 100% along x.
    const side = /\b(left|right)\b|^(0|0%|100%)(\s|$)/.test(value!.trim());
    if (side && !value!.includes("--inline-sign")) found.push(declaration);
  }
  for (const [declaration] of css.matchAll(
    /linear-gradient\(\s*(to (left|right)\b|-?(90|270)deg)[^;]*/g,
  ))
    found.push(declaration);
  for (const [declaration] of css.matchAll(/background-position:\s*[^;}]*\b(left|right)\b[^;}]*/g))
    found.push(declaration);
  for (const [declaration] of css.matchAll(/translateX\((?!0[\s)])[^)]*\)/g))
    found.push(declaration);
  return found;
}

describe("the inline sign", () => {
  const css = compile(join(SRC, "styles/globals.scss")).css;

  it("is 1 on every page and -1 on a right-to-left one", () => {
    expect(css).toMatch(/:root\s*\{\s*--inline-sign:\s*1;\s*\}/);
    expect(css).toMatch(/:root\[dir=["']?rtl["']?\]\s*\{\s*--inline-sign:\s*-1;\s*\}/);
  });
});

// Digits, which Manrope draws in both languages, keep their tracking; so does a page production never serves.
const TRACKED: Readonly<Record<string, string>> = {
  "components/Bento/Bento.module.scss": ".figure",
  "components/Stats/Stats.module.scss": ".value",
  "components/ParticleText/ParticleText.module.scss": ".fallback",
  "app/[lang]/loader-preview/page.module.scss": "",
};

/** Every rule whose letter-spacing is not 0 and does not multiply by --tracking. */
function tracked(css: string): string[] {
  const found: string[] = [];
  for (const [, selector, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g))
    for (const [, value] of body!.matchAll(/letter-spacing:\s*([^;}]+)/g))
      if (!/^(0|normal)$/.test(value!.trim()) && !value!.includes("--tracking"))
        found.push(selector!.trim());
  return found;
}

describe("tracking", () => {
  const css = compile(join(SRC, "styles/globals.scss")).css;

  it("is 1 on every page and 0 wherever the text is Arabic, whose letters join", () => {
    expect(css).toMatch(/:root\s*\{\s*--tracking:\s*1;\s*\}/);
    expect(css).toMatch(/\[lang=["']?ar["']?\]\s*\{\s*--tracking:\s*0;\s*\}/);
  });

  const all = sheets(SRC).map((path) => [relative(SRC, path), path] as const);

  it("finds every stylesheet it lets keep its tracking", () => {
    const names = all.map(([name]) => name);
    for (const name of Object.keys(TRACKED)) expect(names).toContain(name);
  });

  it.each(all)("multiplies every letter-spacing by it: %s", (name, path) => {
    const kept = tracked(compile(path).css);
    if (name in TRACKED) {
      expect(kept).toHaveLength(1);
      expect(kept[0]).toContain(TRACKED[name]);
    } else expect(kept).toEqual([]);
  });

  it("would catch one", () => {
    expect(
      tracked(
        ".a { letter-spacing: -0.02em; } .b { letter-spacing: calc(-0.02em * var(--tracking)); }",
      ),
    ).toEqual([".a"]);
  });
});

describe("physical directions", () => {
  const all = sheets(SRC).map((path) => [relative(SRC, path), path] as const);

  it("finds every stylesheet it exempts, so a moved file is not let off", () => {
    const names = all.map(([name]) => name);
    for (const name of Object.keys(EXEMPT)) expect(names).toContain(name);
  });

  it.each(all.filter(([name]) => !(name in EXEMPT)))("turns over in Arabic: %s", (_name, path) => {
    expect(physical(compile(path).css)).toEqual([]);
  });

  it("would catch one", () => {
    expect(physical(".a{translate:22px 0}")).toEqual(["translate: 22px 0"]);
    expect(physical(".a{translate:calc(22px * var(--inline-sign)) 0}")).toEqual([]);
    expect(physical(".a{translate:0 28px}")).toEqual([]);
    expect(physical(".a{transform-origin:left center}")).toEqual(["transform-origin:left center"]);
    expect(physical(".a{background-position:right center}")).toEqual([
      "background-position:right center",
    ]);
    expect(physical(".a{background-position:center top}")).toEqual([]);
    expect(physical(".a{transform-origin:0 50%}")).toEqual(["transform-origin:0 50%"]);
    expect(physical(".a{transform-origin:50% 0}")).toEqual([]);
    expect(physical(".a{background-image:linear-gradient(to right, red, blue)}")).toHaveLength(1);
    expect(physical(".a{background-image:linear-gradient(to bottom, red, blue)}")).toEqual([]);
  });
});
