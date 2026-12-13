// The seed's Arabic (2.1.0): one JSON file per document, from the path of
// every string of copy to its Arabic. Rich text is listed string by string
// (a span's text, a table's caption, columns and cells), so its Arabic keeps
// the English text's blocks, keys, marks and links exactly, and only the words
// change. Drafted for a native speaker's review; the legal pages for counsel's.
import { readFileSync } from "node:fs";
import path from "node:path";
import { copyOf, type ArabicCopy, type SeedEntry } from "../to-documents";

/** Keys inside rich text that hold structure, never words. */
const NOT_COPY = new Set([
  "_key",
  "_type",
  "style",
  "listItem",
  "level",
  "marks",
  "href",
  "id",
  "field",
  "contact",
  "role",
  "show",
]);

/**
 * An article's picture: its description and caption are copy paths of their
 * own (to-documents.ts), and the Arabic text names it by its _key alone.
 */
const isPicture = (value: unknown) =>
  (value as { _type?: unknown } | null)?._type === "articleImage";

/** Every string of copy inside a piece of rich text, by its path. */
function stringsOf(value: unknown, at: string, out: Record<string, string>): void {
  if (isPicture(value)) return;
  if (typeof value === "string") {
    if (value.trim()) out[at] = value;
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => stringsOf(item, `${at}[${i}]`, out));
    return;
  }
  if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value))
      if (!NOT_COPY.has(key)) stringsOf(item, `${at}.${key}`, out);
}

/**
 * A document's copy as strings: what a translator is given, and what each
 * Arabic file must hold, key for key.
 */
export function flatCopy(entry: SeedEntry): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [at, en] of Object.entries(copyOf(entry))) stringsOf(en, at, out);
  return out;
}

/** The rich text at `at`, its words swapped for the Arabic at their paths. */
function translate(value: unknown, at: string, arabic: Record<string, string>): unknown {
  if (isPicture(value)) {
    const { _type, _key } = value as { _type: string; _key: string };
    return { _type, _key };
  }
  if (typeof value === "string") {
    if (!value.trim()) return value;
    const found = arabic[at];
    if (typeof found !== "string" || !found.trim()) throw new Error(`seed ar: no Arabic for ${at}`);
    return found;
  }
  if (Array.isArray(value)) return value.map((item, i) => translate(item, `${at}[${i}]`, arabic));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        NOT_COPY.has(key) ? item : translate(item, `${at}.${key}`, arabic),
      ]),
    );
  return value;
}

/**
 * A document's Arabic as toDocument takes it, built from its file: strings as
 * they are, rich text rebuilt from the English. A string the file lacks, or
 * one it has that is not copy, throws.
 */
export function arabicCopy(entry: SeedEntry, arabic: Record<string, string>): ArabicCopy {
  const expected = flatCopy(entry);
  for (const key of Object.keys(arabic))
    if (!(key in expected)) throw new Error(`seed ar: ${entry.id} has Arabic for no copy, ${key}`);
  return Object.fromEntries(
    Object.entries(copyOf(entry)).map(([at, en]) => [at, translate(en, at, arabic)]),
  );
}

/** The Arabic file for a document. */
export function arabicFile(id: string): Record<string, string> {
  return JSON.parse(readFileSync(path.join(__dirname, `${id}.json`), "utf8")) as Record<
    string,
    string
  >;
}

/** A path's steps: `a.b[2].c` is a, b, 2, c. */
function steps(at: string): (string | number)[] {
  const out: (string | number)[] = [];
  at.split(/\.|\[(\d+)\]/).forEach((step, i) => {
    if (step) out.push(i % 2 ? Number(step) : step);
  });
  return out;
}

/**
 * A document in render shape in Arabic: the English with every string of copy
 * replaced, as getDoc returns it for an /ar page. The file must have exactly
 * the strings the English has.
 */
export function arabicValue(entry: SeedEntry, arabic: Record<string, string>): unknown {
  const expected = flatCopy(entry);
  const missing = Object.keys(expected).filter((key) => !(key in arabic));
  const extra = Object.keys(arabic).filter((key) => !(key in expected));
  if (missing.length || extra.length)
    throw new Error(
      `seed ar: ${entry.id} ${missing.length ? `lacks ${missing.join(", ")}` : ""}${extra.length ? ` has no copy at ${extra.join(", ")}` : ""}`,
    );
  type Branch = Record<string | number, unknown>;
  // Plain JSON, copied so the English entry is left as it was; not
  // structuredClone, which Jest's browser environment does not have.
  const value = JSON.parse(JSON.stringify(entry.value)) as Branch;
  for (const [at, text] of Object.entries(arabic)) {
    if (typeof text !== "string" || !text.trim())
      throw new Error(`seed ar: ${entry.id} ${at} is empty`);
    const path = steps(at);
    const last = path.pop()!;
    const node = path.reduce<Branch>((branch, step) => branch[step] as Branch, value);
    node[last] = text;
  }
  return value;
}
