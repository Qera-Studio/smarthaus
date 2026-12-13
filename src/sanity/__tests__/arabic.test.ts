/**
 * @jest-environment node
 */
import { ARABIC_MISSING, ARABIC_STALE, arabicRule, valueAt } from "../arabic";
import { localeString, localeText } from "../schema/primitives";
import { localeBlocks } from "../schema/legal";
import { localeArticle } from "../schema/blog";

/**
 * The Arabic publish rule (2.1.0): Arabic wherever English is, and an English
 * edit refused unless its Arabic changed with it. The Studio's client is a
 * stand-in that answers with the published document, and counts its reads.
 */

let documents = 0;
/** A fresh id per case: the rule keeps a published document for five seconds. */
const nextId = () => `doc-${(documents += 1)}`;

function context(parent: unknown, published?: unknown, path: unknown[] = ["hero", "title", "ar"]) {
  const reads: unknown[] = [];
  return {
    reads,
    value: {
      parent,
      path,
      document: { _id: `drafts.${nextId()}` },
      getClient: (options: unknown) => ({
        fetch: async (query: string, params: unknown) => {
          reads.push({ options, query, params });
          return published;
        },
      }),
    } as never,
  };
}

describe("arabicRule", () => {
  it("asks nothing of a piece of copy whose English is empty", async () => {
    expect(await arabicRule(undefined, context({}).value)).toBe(true);
    expect(await arabicRule(undefined, context({ en: "  " }).value)).toBe(true);
    expect(await arabicRule(undefined, context({ en: [] }).value)).toBe(true);
  });

  it("refuses English with no Arabic beside it, a string or rich text", async () => {
    expect(await arabicRule(undefined, context({ en: "Lighting" }).value)).toBe(ARABIC_MISSING);
    expect(await arabicRule(" ", context({ en: "Lighting" }).value)).toBe(ARABIC_MISSING);
    expect(await arabicRule([], context({ en: [{ _key: "a" }] }).value)).toBe(ARABIC_MISSING);
  });

  it("passes new copy with its Arabic, with nothing published to compare", async () => {
    expect(await arabicRule("إضاءة", context({ en: "Lighting" }).value)).toBe(true);
  });

  it("refuses an English edit whose Arabic stayed as published", async () => {
    const published = { hero: { title: { en: "Lighting", ar: "إضاءة" } } };
    const { value } = context({ en: "Lights", ar: "إضاءة" }, published);
    expect(await arabicRule("إضاءة", value)).toBe(ARABIC_STALE);
  });

  it("passes an English edit made with its Arabic, and an Arabic edit alone", async () => {
    const published = { hero: { title: { en: "Lighting", ar: "إضاءة" } } };
    expect(await arabicRule("الأضواء", context({ en: "Lights" }, published).value)).toBe(true);
    expect(await arabicRule("الإضاءة", context({ en: "Lighting" }, published).value)).toBe(true);
    expect(await arabicRule("إضاءة", context({ en: "Lighting" }, published).value)).toBe(true);
  });

  it("lets the first Arabic in beside English already published without one", async () => {
    const published = { hero: { title: { en: "Lighting" } } };
    expect(await arabicRule("إضاءة", context({ en: "Lights" }, published).value)).toBe(true);
  });

  it("compares rich text whole, keys and all", async () => {
    const block = (text: string) => [{ _key: "a", children: [{ text }] }];
    const published = { intro: { en: block("Hello"), ar: block("مرحبا") } };
    const path = ["intro", "ar"];
    expect(
      await arabicRule(block("مرحبا"), context({ en: block("Hi") }, published, path).value),
    ).toBe(ARABIC_STALE);
    expect(
      await arabicRule(block("أهلا"), context({ en: block("Hi") }, published, path).value),
    ).toBe(true);
  });

  it("finds the field inside a list by its key", async () => {
    const published = { faqs: [{ _key: "q1", answer: { en: "Yes.", ar: "نعم." } }] };
    const path = ["faqs", { _key: "q1" }, "answer", "ar"];
    expect(await arabicRule("نعم.", context({ en: "Yes, always." }, published, path).value)).toBe(
      ARABIC_STALE,
    );
  });

  it("reads the published document by its id, through the Studio's pinned client", async () => {
    const { value, reads } = context({ en: "Lighting" }, undefined);
    await arabicRule("إضاءة", value);
    expect(reads).toEqual([
      {
        options: { apiVersion: "2026-11-01" },
        query: "*[_id == $id][0]",
        params: { id: `doc-${documents}` },
      },
    ]);
  });

  it("reads it once for every field of a pass", async () => {
    const reads: unknown[] = [];
    const shared = {
      document: { _id: "drafts.shared" },
      getClient: () => ({
        fetch: async () => {
          reads.push(1);
          return undefined;
        },
      }),
    };
    for (const name of ["title", "lede", "cta"])
      await arabicRule("س", { ...shared, parent: { en: "x" }, path: [name, "ar"] } as never);
    expect(reads).toHaveLength(1);
  });

  it("still answers when the read fails, judging the copy alone", async () => {
    const failing = {
      parent: { en: "Lighting" },
      path: ["hero", "ar"],
      document: { _id: nextId() },
      getClient: () => ({ fetch: () => Promise.reject(new Error("offline")) }),
    } as never;
    expect(await arabicRule("إضاءة", failing)).toBe(true);
    expect(await arabicRule("", failing)).toBe(ARABIC_MISSING);
  });

  it("asks nothing of a document with no id yet", async () => {
    const fresh = {
      parent: { en: "Lighting" },
      path: ["ar"],
      document: {},
      getClient: () => {
        throw new Error("not called");
      },
    } as never;
    expect(await arabicRule("إضاءة", fresh)).toBe(true);
  });
});

describe("valueAt", () => {
  const doc = { a: [{ _key: "k", b: ["x", "y"] }] };

  it("walks fields, indexes and keys", () => {
    expect(valueAt(doc, ["a", { _key: "k" }, "b", 1])).toBe("y");
    expect(valueAt(doc, ["a", 0, "b", 0])).toBe("x");
    expect(valueAt(doc, [])).toBe(doc);
  });

  it("finds nothing where the path leaves the document", () => {
    expect(valueAt(doc, ["a", { _key: "missing" }, "b"])).toBeUndefined();
    expect(valueAt(doc, ["a", 0, "b", 0, "deeper"])).toBeUndefined();
    expect(valueAt(doc, ["nope", "b"])).toBeUndefined();
    expect(valueAt(doc, ["a", [0, 1]])).toBeUndefined();
    expect(valueAt(undefined, ["a"])).toBeUndefined();
  });
});

describe("where it runs", () => {
  /** The validators a field hands to `custom`, run against a stand-in Rule. */
  const customs = (field: { validation?: (rule: never) => unknown }) => {
    const found: ((value: unknown, context: unknown) => unknown)[] = [];
    const rule: unknown = new Proxy(
      {},
      {
        get: (_t, prop: string) => (fn?: unknown) => {
          if (prop === "custom") found.push(fn as never);
          return rule;
        },
      },
    );
    field.validation?.(rule as never);
    return found;
  };
  const arabicOf = (type: { fields?: { name: string }[] }) =>
    type.fields!.find((f) => f.name === "ar") as { title?: string; validation?: never };

  it.each([
    ["a line", localeString],
    ["a paragraph", localeText],
    ["the legal text", localeBlocks],
    ["an article", localeArticle],
  ])("guards the Arabic of %s, which is no longer marked as waiting", async (_n, type) => {
    const ar = arabicOf(type);
    expect(ar.title).toBe("Arabic");
    const [check] = customs(ar);
    const english = type === localeString || type === localeText ? "Words" : [{ _key: "a" }];
    expect(await check!(undefined, context({ en: english }).value)).toBe(ARABIC_MISSING);
  });

  it("runs the claims audit on the Arabic of a line once it is there", async () => {
    const [check] = customs(arabicOf(localeString));
    expect(await check!("خدمة لا مثيل لها", context({ en: "Service" }).value)).toEqual(
      expect.stringContaining("superlative"),
    );
    expect(await check!("خدمة", context({ en: "Service" }).value)).toBe(true);
  });
});
