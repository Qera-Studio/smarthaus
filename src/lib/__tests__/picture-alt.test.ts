import { existsSync } from "node:fs";
import { join } from "node:path";

import { altFor } from "../picture-alt";
import { claimProblem } from "../../sanity/claims";
import { HARDWARE_ICONS } from "../../sanity/schema/home-page";
import { ABOUT_ICONS } from "../../sanity/schema/pages";
import DRAWINGS from "../../components/Solution/drawings.json";
import { PROCESS_DRAWINGS } from "../../components/Solution/SolutionPage";

// SolutionPage's form imports the server action, which wants a TextEncoder
// jsdom does not have. Only its list of drawings is read here.
jest.mock("../../app/[lang]/contact/actions", () => ({}));

/**
 * The alt text of the pictures kept in code: the About and hardware icons,
 * which the Studio picks by file name, and the solution pages' drawings. No
 * picture on the site is decoration (Shivanshu, 2026-12-03). What fails
 * quietly: a file added to a list with no words, words that say nothing, a
 * description that repeats another's, and copy that breaks the house rules.
 */

const PUBLIC = join(process.cwd(), "public");
const GROUPS = [
  { dir: "about/icons", files: ABOUT_ICONS },
  { dir: "hero/hardware/icons", files: HARDWARE_ICONS },
  // Drawn inline since 2026-12-19, so their words name drawings.json's keys.
  { dir: "drawings.json", files: PROCESS_DRAWINGS },
] as const;
const ALL = GROUPS.flatMap(({ dir, files }) => files.map((file) => ({ dir, file })));

describe("altFor", () => {
  it.each(ALL)("describes $dir/$file", ({ file }) => {
    const alt = altFor(file);
    expect(alt.trim()).toBe(alt);
    expect(alt.split(" ").length).toBeGreaterThanOrEqual(3);
  });

  it.each(ALL)("describes a file that exists: $dir/$file", ({ dir, file }) => {
    if (dir === "drawings.json") expect(Object.keys(DRAWINGS)).toContain(file);
    else expect(existsSync(join(PUBLIC, dir, file))).toBe(true);
  });

  it.each(ALL)("keeps $file to the house rules", ({ file }) => {
    expect(claimProblem(altFor(file))).toBeNull();
    expect(altFor(file)).not.toContain("—");
    expect(altFor(file)).not.toMatch(/!/);
  });

  it.each(ALL)(
    "does not say 'image' or 'picture' of $file: a screen reader already does",
    ({ file }) => {
      expect(altFor(file)).not.toMatch(/\b(image|picture|icon|photo)\b/i);
    },
  );

  it("gives every picture its own words", () => {
    const alts = ALL.map(({ file }) => altFor(file));
    expect(new Set(alts).size).toBe(alts.length);
  });

  it("throws on a file it has no words for, so the build fails instead", () => {
    expect(() => altFor("new-icon.svg")).toThrow(/No alt text for "new-icon\.svg"/);
    expect(() => altFor("")).toThrow(/src\/lib\/picture-alt\.ts/);
  });

  it("does not read a property every object has", () => {
    expect(() => altFor("toString")).toThrow();
    expect(() => altFor("constructor")).toThrow();
  });
});

describe("altFor in Arabic", () => {
  const ARABIC = /[؀-ۿ]/;

  it.each(ALL)("describes $dir/$file in Arabic, in Arabic script", ({ file }) => {
    const alt = altFor(file, "ar");
    expect(alt).toMatch(ARABIC);
    expect(alt).not.toMatch(/[A-Za-z]/);
    expect(alt.trim()).toBe(alt);
    expect(alt).not.toBe(altFor(file));
  });

  it.each(ALL)("keeps the Arabic for $file to the house rules", ({ file }) => {
    const alt = altFor(file, "ar");
    expect(claimProblem(alt)).toBeNull();
    expect(alt).not.toMatch(/[—!]/);
    // صورة and أيقونة: a screen reader already says it is a picture.
    expect(alt).not.toMatch(/(^|\s)(صورة|أيقونة|رمز)(\s|$)/);
  });

  it("gives every picture its own words in Arabic too", () => {
    const alts = ALL.map(({ file }) => altFor(file, "ar"));
    expect(new Set(alts).size).toBe(alts.length);
  });

  it("fails the build in Arabic too, for a file with no words", () => {
    expect(() => altFor("new-icon.svg", "ar")).toThrow(/No alt text for "new-icon\.svg"/);
    expect(() => altFor("toString", "ar")).toThrow();
  });
});
