/**
 * @jest-environment node
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { SEED } from "../../../../sanity/seed";
import { arabicFile } from "../../../../sanity/seed/ar";

/**
 * Neither licence number is on the site (Shivanshu, 2026-12-20: "Remove the
 * trade license and Sira license numbers from the website"). The two legal
 * pages' tables of who the company is are the one place either may stand.
 * The words "SIRA licence" stay: the licence is real, and a fact about it.
 */

const NUMBERS = /897839|SSP\s*\d{6,}/i;
const LEGAL_TABLES = ["legal-privacy", "legal-terms"];
const ROOT = process.cwd();

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === "__tests__" ? [] : sources(full);
    return /\.(?:tsx?|json|scss|md)$/.test(name) ? [full] : [];
  });

describe("the licence numbers", () => {
  it.each(
    SEED.map((entry) => [entry.id, entry] as const).filter(([id]) => !LEGAL_TABLES.includes(id)),
  )("are not in %s, in either language", (id, entry) => {
    expect(JSON.stringify(entry.value)).not.toMatch(NUMBERS);
    expect(JSON.stringify(arabicFile(id))).not.toMatch(NUMBERS);
  });

  it("are in nothing the code writes", () => {
    const files = sources(join(ROOT, "src"));
    expect(files.length).toBeGreaterThan(200);
    const found = files.filter((file) => NUMBERS.test(readFileSync(file, "utf8")));
    expect(found.map((file) => file.slice(ROOT.length + 1))).toEqual([]);
  });

  it("have no field in the Studio's site settings to come back through", () => {
    const { identity } = SEED.find((entry) => entry.id === "siteSettings")!.value as {
      identity: object;
    };
    expect(Object.keys(identity).filter((name) => /licen[cs]e/i.test(name))).toEqual([]);
  });
});
