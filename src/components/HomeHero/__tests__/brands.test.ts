import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { BRAND_RUNS, BRANDS, BRANDS_LABEL, DRIFT_RUNS } from "../brands";

/**
 * The makers in the hero's rail. Each is a claim (AGENTS.md, claims audit:
 * TIS and Fibaro, confirmed partners since 2026-10-06, the only two shown from
 * 2026-11-30, LifeSmart, approved 2026-12-12, and Aqara, back 2026-12-14), so the list is pinned and a
 * new maker is a deliberate edit. What fails
 * quietly: a file that is not there (a broken image in the rail), a size that
 * stretches the mark, and a loop too short for a wide screen, which shows a
 * gap as it wraps.
 */

const DIR = join(process.cwd(), "public/hero/brands");

/** A mark's own shape: an SVG's viewBox, or a PNG's header. */
function shape(file: string): { width: number; height: number } {
  const path = join(DIR, file);
  if (file.endsWith(".svg")) {
    const box = readFileSync(path, "utf8").match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    if (!box) throw new Error(`${file} has no viewBox`);
    return { width: Number(box[1]), height: Number(box[2]) };
  }
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("the makers' marks", () => {
  it("are TIS, Fibaro, LifeSmart and Aqara, in that order (Shivanshu, 2026-11-30, 2026-12-12 and 2026-12-14)", () => {
    expect(BRANDS.map((b) => b.name)).toEqual(["TIS", "Fibaro", "LifeSmart", "Aqara"]);
  });

  it("drift again with four makers: the list is laid out as many times as the drift needs (Shivanshu, 2026-12-14)", () => {
    expect(BRAND_RUNS).toBe(DRIFT_RUNS);
  });

  it("leaves no other maker's file behind in the rail's folder", () => {
    expect(readdirSync(DIR).sort()).toEqual(BRANDS.map((b) => b.logo).sort());
  });

  it("name no maker twice, and no file twice", () => {
    expect(new Set(BRANDS.map((b) => b.name)).size).toBe(BRANDS.length);
    expect(new Set(BRANDS.map((b) => b.logo)).size).toBe(BRANDS.length);
  });

  it.each(BRANDS.map((b) => [b.name, b] as const))("%s has its file", (_name, brand) => {
    expect(existsSync(join(DIR, brand.logo))).toBe(true);
    expect(brand.logo).toMatch(/^[a-z0-9]+\.(svg|png)$/);
  });

  it.each(BRANDS.map((b) => [b.name, b] as const))(
    "%s is drawn at its own shape, within 3%",
    (_name, brand) => {
      const own = shape(brand.logo);
      const drawn = brand.width / brand.height;
      expect(Math.abs(drawn / (own.width / own.height) - 1)).toBeLessThan(0.03);
    },
  );

  it("draws every mark 2px under its own height (Shivanshu, 2026-11-14)", () => {
    for (const brand of BRANDS) expect(brand.height).toBe(shape(brand.logo).height - 2);
  });

  it("are all SVGs, sharp on any screen, since TIS's and Fibaro's came (2026-12-13)", () => {
    for (const brand of BRANDS) expect(brand.logo).toMatch(/\.svg$/);
  });

  it("show only shapes the rail's one white can draw: no picture inside, and a cut-out for Fibaro's holes", () => {
    for (const brand of BRANDS) {
      const svg = readFileSync(join(DIR, brand.logo), "utf8");
      expect(svg).not.toMatch(/<image|data:image/);
    }
    // Its trace draws the holes in A, B, R and O as white shapes on black
    // letters, which brightness(0) invert(1) would fill in: a mask cuts them.
    expect(readFileSync(join(DIR, "fibaro.svg"), "utf8")).toMatch(
      /<mask id="fibaro"[\s\S]*mask="url\(#fibaro\)"/,
    );
  });

  it("keeps every mark under 28px tall, so the rail reads as one line", () => {
    for (const brand of BRANDS) expect(brand.height).toBeLessThanOrEqual(28);
  });

  it("has a name a screen reader can say for the rail", () => {
    expect(BRANDS_LABEL).toBe("Brands we work with");
  });

  it("keeps a drift long enough that what the loop shows is wider than a 2560px screen", () => {
    // One run is every mark and the 80px after each (HomeHero.module.scss,
    // .brandList). The rail moves by one run, so the rest must fill a screen.
    const run = BRANDS.reduce((sum, b) => sum + b.width + 80, 0);
    expect(run * (DRIFT_RUNS - 1)).toBeGreaterThan(2560);
  });

  it("keeps it to no more runs than that needs, for the page's element budget", () => {
    // The check above, failed by one run fewer: not wider than the screen.
    // Equal fails it too, as it does now: 5 runs of 512px are 2560px exactly.
    const run = BRANDS.reduce((sum, b) => sum + b.width + 80, 0);
    expect(run * (DRIFT_RUNS - 2)).toBeLessThanOrEqual(2560);
  });

  it("states nothing about any maker beyond its name", () => {
    for (const brand of BRANDS) {
      expect(Object.keys(brand).sort()).toEqual(["height", "logo", "name", "width"]);
    }
  });
});
