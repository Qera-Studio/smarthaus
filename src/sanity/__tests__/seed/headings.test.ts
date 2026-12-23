import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { SEED } from "../../../../sanity/seed";

/**
 * No heading ends in a full stop, in either language (the design review,
 * done 2026-12-12 with the copy Shivanshu approved). A heading here is any
 * field named heading or title, or ending in Heading or Title, outside the
 * search metadata, whose own titles are a page's name, not a sentence.
 */

const HEADING = /^(heading|title)$|(Heading|Title)$/;

type Found = { at: string; text: string };

function headings(value: unknown, at: string): Found[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => headings(v, `${at}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, v]) => {
    if (key === "seo") return [];
    const here =
      HEADING.test(key) && typeof v === "string" ? [{ at: `${at}.${key}`, text: v }] : [];
    return [...here, ...headings(v, `${at}.${key}`)];
  });
}

const ENGLISH = SEED.flatMap(({ id, value }) => headings(value, id));

const AR_DIR = join(process.cwd(), "sanity", "seed", "ar");
const ARABIC = readdirSync(AR_DIR)
  .filter((file) => file.endsWith(".json"))
  .flatMap((file) =>
    Object.entries(JSON.parse(readFileSync(join(AR_DIR, file), "utf8")) as Record<string, string>)
      .filter(([path]) => !path.startsWith("seo.") && HEADING.test(path.split(".").at(-1)!))
      .map(([path, text]) => ({ at: `${file} ${path}`, text })),
  );

describe("the seed's headings", () => {
  it("finds them in both languages, so the checks below are not vacuous", () => {
    expect(ENGLISH.length).toBeGreaterThan(100);
    expect(ARABIC.length).toBeGreaterThan(100);
    expect(ENGLISH.map((h) => h.text)).toContain("Smart home at your fingertips");
  });

  it.each([
    ["English", ENGLISH],
    ["Arabic", ARABIC],
  ])("never end in a full stop, in %s", (_, found) => {
    expect(found.filter(({ text }) => /[.۔]$/.test(text.trim()))).toEqual([]);
  });

  it("are in sentence case: no second word capitalised but a name", () => {
    // The review's list: "Get In Touch", "Talk To Us", "About Us", the
    // articles' titles. A name keeps its capital (Smarthaus, WhatsApp, the
    // packages and plans), so this reads the common words only.
    const common = /\s(In|To|Us|Our|The|Of|On|At|And|For|With|Your|Is|Are|Asked|Questions)\b/;
    expect(ENGLISH.filter(({ text }) => common.test(text))).toEqual([]);
  });
});
