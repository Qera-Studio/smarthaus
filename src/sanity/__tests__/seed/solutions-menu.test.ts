import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { SOLUTION_SLUGS } from "../../content";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";

const { items: SOLUTIONS_MENU_ITEMS } = SITE_SETTINGS.solutionsMenu;

/**
 * The Solutions menu's content. What fails quietly: a picture path that does
 * not resolve (next/image draws a broken box, not a build error), a label
 * that drifts from the Figma, and a stand-in picture published as if final.
 */

const DIR = join(process.cwd(), "public/hero/navBar");

describe("solutions menu content", () => {
  it("has the eight solutions, in the Figma's order, each once", () => {
    expect(SOLUTIONS_MENU_ITEMS.map((item) => item.label)).toEqual([
      "Cameras",
      "Lighting",
      "Audio",
      "AC",
      "Garage",
      "Smart lock",
      "Wall controller",
      "Curtains",
    ]);
    const ids = SOLUTIONS_MENU_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says "Lighting", not the Figma\'s "Lightings"', () => {
    expect(SOLUTIONS_MENU_ITEMS.map((item) => item.label)).not.toContain("Lightings");
  });

  // One without a page would be left out of the menu and the footer (Nav's
  // solutionLinks), so every one the seed lists has a page.
  it("lists only solutions with a page of their own", () => {
    for (const item of SOLUTIONS_MENU_ITEMS) expect(SOLUTION_SLUGS).toContain(item.id);
  });

  it("points each at a picture that exists", () => {
    for (const item of SOLUTIONS_MENU_ITEMS) {
      expect(existsSync(join(process.cwd(), "public", item.image.src))).toBe(true);
    }
  });

  it("uses each picture once, and every picture in the folder", () => {
    const used = SOLUTIONS_MENU_ITEMS.map((item) =>
      item.image.src.replace("/hero/navBar/", ""),
    ).sort();
    expect(new Set(used).size).toBe(used.length);
    const files = readdirSync(DIR).filter((name) => !name.startsWith("."));
    expect(files.sort()).toEqual(used);
  });

  it("names its files plainly: no spaces, served as JPEG", () => {
    for (const item of SOLUTIONS_MENU_ITEMS) {
      expect(item.image.src).toMatch(/^\/hero\/navBar\/[a-z_]+\.jpg$/);
    }
  });

  // The pictures are licensed stock, a stand-in the client agreed to
  // (Shivanshu, 2026-10-28). This fails once the last marker is cleared, so
  // publishing final pictures is a deliberate act: update this test with it.
  it("marks every picture as pending", () => {
    for (const item of SOLUTIONS_MENU_ITEMS) expect(item.image.stock).toBe(true);
  });

  it("slips in no em dash", () => {
    for (const item of SOLUTIONS_MENU_ITEMS) expect(item.label).not.toContain("—");
  });
});
