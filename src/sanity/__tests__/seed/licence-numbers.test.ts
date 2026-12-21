/**
 * @jest-environment node
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { SEED } from "../../../../sanity/seed";
import { arabicFile } from "../../../../sanity/seed/ar";

/**
 * Neither licence number is on the site (Shivanshu, 2026-12-20: "Remove the
 * trade license and Sira license numbers from the website"), but for the trade
 * licence number in the two legal pages' tables of who the company is (the same
 * day: "yes, keep the trade licence there and remove the SIRA number"). The
 * Commercial Register Number stands beside it there and nowhere else: a
 * company has to state it on its website (Cabinet Decision 107 of 2022,
 * Article 7), and it is not the trade licence's number (checklist 177).
 * The words "SIRA licence" stay: the licence is real, and a fact about it.
 */

const SIRA_NUMBER = /SSP\s*\d{6,}/i;
const NUMBERS = /897839|1505109|SSP\s*\d{6,}/i;
const LEGAL_TABLES = ["legal-privacy", "legal-terms"];

/** Each legal page's table of who the company is, row by row, in both languages. */
const COMPANY_ROWS = {
  "legal-privacy": [
    ["Legal entity", "الكيان القانوني"],
    ["Trading as", "الاسم التجاري"],
    ["Trade licence number", "رقم الرخصة التجارية"],
    ["Commercial Register Number", "رقم السجل التجاري"],
    ["Licensing authority", "جهة الترخيص"],
    ["Registered address", "العنوان المسجل"],
    ["Privacy contact", "التواصل بشأن الخصوصية"],
    ["General contact", "التواصل العام"],
    ["Phone", "الهاتف"],
  ],
  "legal-terms": [
    ["Legal entity", "الكيان القانوني"],
    ["Trading as", "الاسم التجاري"],
    ["Trade licence number", "رقم الرخصة التجارية"],
    ["Commercial Register Number", "رقم السجل التجاري"],
    ["Registered address", "العنوان المسجّل"],
    ["Contact", "التواصل"],
    ["Phone", "الهاتف"],
  ],
};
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

  it.each(Object.entries(COMPANY_ROWS))(
    "leave %s the trade licence and register numbers alone, each row beside its own Arabic",
    (id, rows) => {
      const { value } = SEED.find((entry) => entry.id === id)!;
      const arabic = arabicFile(id);
      expect(JSON.stringify(value)).not.toMatch(SIRA_NUMBER);
      expect(JSON.stringify(arabic)).not.toMatch(SIRA_NUMBER);

      const { sections } = value as {
        sections: { body: { rows?: { label: string; value?: string }[] }[] }[];
      };
      const table = sections[0]!.body[1]!.rows!;
      const at = (index: number, part: string) =>
        arabic[`sections[0].body[1].rows[${index}].${part}`];
      expect(table.map((row, index) => [row.label, at(index, "label")])).toEqual(rows);
      expect(at(rows.length, "label")).toBeUndefined();

      const inBoth = (label: string) => {
        const index = table.findIndex((row) => row.label === label);
        return [table[index]!.value, at(index, "value")];
      };
      expect(inBoth("Trade licence number")).toEqual(["897839", "897839"]);
      expect(inBoth("Commercial Register Number")).toEqual(["1505109", "1505109"]);
    },
  );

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
