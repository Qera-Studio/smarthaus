import { compile } from "sass";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Right to left (2.1.0). Logical properties turn over with the page's dir by
 * themselves; what CSS has no logical form for does not. A translate along
 * x, a transform-origin at a side or a background at one is a physical
 * direction, and in Arabic it points the wrong way: the knob of the consent
 * switch slid off its track, and the small button's tap area sat off its
 * centre. Each now multiplies by --inline-sign, 1 in English and -1 in
 * Arabic. This finds any that does not.
 */

const SRC = join(process.cwd(), "src");

/**
 * Stylesheets that keep a physical direction on purpose. The hero's strip and
 * makers' marks are pictures without a reading order, pinned to ltr so their
 * loop (two copies moved left by half) has no seam in either language. The
 * rest are unmounted, and come back through their own decision.
 */
const EXEMPT: Readonly<Record<string, string>> = {
  "components/HomeHero/HomeHero.module.scss": "the strip and marks are pinned to ltr",
  "components/Hero/Hero.module.scss": "the villa, unmounted",
  "components/FluidHero/FluidHero.module.scss": "the fluid hero, unmounted",
  "components/Partners/Partners.module.scss": "the partner cards, unmounted",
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
