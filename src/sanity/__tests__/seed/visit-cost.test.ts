/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { SEED } from "../../../../sanity/seed";
import { arabicFile } from "../../../../sanity/seed/ar";

/**
 * The site never says or hints what a site visit costs, in English or Arabic
 * (Shivanshu, 2026-12-21, row 210). So "free" and its like are refused in all
 * of the copy, not only beside the word "visit": "Is it free?" would say it
 * too, and a link splits a sentence into strings that each say half.
 */
const ENGLISH =
  /\bfree\b|complimentary|without charge|\b(?:no|at no) (?:charge|cost|fee)\b|\bow(?:e|ing) (?:us )?nothing|costs? (?:you )?nothing|nothing to pay|paid visit|credited in full/i;
const ARABIC = /مجان|(?:دون|بلا|بدون) (?:أي )?(?:مقابل|رسوم|تكلفة)|لا تدين|لا يترتب عليك/;

/** "Free" about something else, each in the words the site says it in. */
const ALLOWED = [
  "not passed to whoever is free",
  "Exercising them is free",
  "will be free of viruses",
  "free of error at every moment",
  "timely, or error-free",
  "وممارستها مجانية",
];
const allowed = (text: string) => ALLOWED.some((phrase) => text.includes(phrase));

/** Every string in a document, by its path. */
function strings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) =>
    strings(item, Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key),
  );
}

const saysCost = (found: [string, unknown][]) =>
  found.filter(([, text]) => {
    const words = String(text);
    return (ENGLISH.test(words) || ARABIC.test(words)) && !allowed(words);
  });

describe("what a site visit costs", () => {
  it("is what the patterns here are for: the words that said it, in both languages", () => {
    const said = [
      "Is the visit free?",
      " is free, with no obligation, whether or not you go ahead.",
      "Book a free smart home site visit in Dubai",
      "No. If you decide not to proceed, you keep the report and owe nothing.",
      "If you decide not to go ahead, you keep the report and owe us nothing.",
      "A visit at no cost",
      "You get a real technical survey of your home, and it costs you nothing.",
      "هل الزيارة مجانية؟",
      "نزورك مجانًا",
      "زيارة معاينة دون أي مقابل",
      "تحتفظ بالتقرير ولا تدين لنا بشيء.",
      "يبقى التقرير معك ولا يترتب عليك أي شيء.",
    ];
    expect(saysCost(said.map((text) => ["", text])).map(([, text]) => text)).toEqual(said);
  });

  it("lets a visit be spoken of, and the other things that are free", () => {
    const fine = [
      "The site visit comes with no obligation.",
      "A technician feels for the freedom a cable has in its conduit.",
      "The final price is fixed and itemised after a site visit.",
      "كم يكلّف النظام؟",
      "ويُحدَّد بعد زيارة معاينة يمرّ فيها فني",
      ...ALLOWED,
    ];
    expect(saysCost(fine.map((text) => ["", text]))).toEqual([]);
  });

  it("is still about words the site uses, for every one allowed", () => {
    const copy = SEED.flatMap(({ id, value }) => [
      ...strings(value).map(([, text]) => text),
      ...Object.values(arabicFile(id)).map(String),
    ]);
    expect(ALLOWED.filter((phrase) => !copy.some((text) => text.includes(phrase)))).toEqual([]);
  });

  it.each(SEED.map(({ id, value }) => [id, value] as const))("is not said in %s", (id, value) => {
    expect(saysCost(strings(value))).toEqual([]);
    expect(saysCost(Object.entries(arabicFile(id)))).toEqual([]);
  });

  it("is not said in the code's own words", () => {
    const folder = join(process.cwd(), "src/content");
    const files = readdirSync(folder).filter((name) => name.endsWith(".ts"));
    expect(files).toContain("ui.ts");
    const lines = files.flatMap((name) =>
      readFileSync(join(folder, name), "utf8")
        .split("\n")
        .map((line, index): [string, string] => [`${name}:${index + 1}`, line]),
    );
    expect(saysCost(lines)).toEqual([]);
  });
});
