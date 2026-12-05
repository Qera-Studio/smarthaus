/**
 * @jest-environment node
 */
import {
  arabicPatches,
  plain,
  transaction,
  withProductionAssets,
} from "../arabic-to-production.mjs";

/**
 * The production Arabic write (scripts/arabic-to-production.mjs): what it may
 * set, what it leaves for a translator, and that what it sends is safe to
 * send. Production's English is the Studio's, so every case here is about not
 * writing Arabic for English it was not translated from.
 */

const text = (en: string, ar?: string) => ({
  _type: "localeString",
  en,
  ...(ar === undefined ? {} : { ar }),
});
const block = (key: string, words: string, extra: Record<string, unknown> = {}) => ({
  _key: key,
  _type: "block",
  style: "normal",
  markDefs: [],
  children: [{ _type: "span", text: words, marks: [] }],
  ...extra,
});

describe("plain, the form two copies of the same words share", () => {
  it("ignores keys, the order of fields, and where a picture's file is", () => {
    expect(plain({ _key: "a", b: 1, a: 2, asset: { _ref: "x" } })).toBe(
      plain({ a: 2, b: 1, _sanityAsset: "image@file:///y", _key: "z" }),
    );
  });

  it("ignores the empty span the Studio puts before a heading's anchor", () => {
    const studio = {
      children: [
        { _type: "span", text: "" },
        { _type: "anchor", id: "cookies" },
      ],
    };
    expect(plain(studio)).toBe(plain({ children: [{ _type: "anchor", id: "cookies" }] }));
  });

  it("ignores Arabic inside the English, and still tells different words apart", () => {
    expect(plain({ alt: text("A garden", "حديقة") })).toBe(plain({ alt: text("A garden") }));
    expect(plain([block("a", "One")])).not.toBe(plain([block("a", "Two")]));
  });
});

describe("withProductionAssets", () => {
  const seedFigure = { _type: "figure", _sanityAsset: "image@file:///garden.png", alt: text("x") };
  const own = { _type: "figure", asset: { _ref: "image-abc-10x10-png" }, hotspot: { x: 0.5 } };

  it("gives each seed picture the file of the picture in its place in production", () => {
    const out = withProductionAssets([{ image: seedFigure }], [{ image: own }]);
    expect(out).toEqual([
      { image: { _type: "figure", alt: text("x"), asset: own.asset, hotspot: own.hotspot } },
    ]);
    expect(JSON.stringify(out)).not.toContain("_sanityAsset");
  });

  it("refuses when the two do not have the same pictures, rather than send a broken one", () => {
    expect(withProductionAssets([{ image: seedFigure }], [])).toBeNull();
    expect(withProductionAssets([], [{ image: own }])).toBeNull();
  });

  it("passes text without pictures through unchanged", () => {
    expect(withProductionAssets("مرحبًا", "Hello")).toBe("مرحبًا");
  });
});

describe("arabicPatches", () => {
  it("sets the Arabic where production's English is still the seed's", () => {
    const patches = arabicPatches(
      { title: text("Pricing") },
      { title: text("Pricing", "الأسعار") },
    );
    expect(patches.set).toEqual({ "title.ar": "الأسعار" });
    expect(patches.changed).toEqual([]);
  });

  it("lists a field an editor has changed, and writes nothing for it", () => {
    const patches = arabicPatches(
      { title: text("Our prices") },
      { title: text("Pricing", "الأسعار") },
    );
    expect(patches.set).toEqual({});
    expect(patches.changed).toEqual(["title"]);
  });

  it("follows an array by its keys, writing the path Sanity patches by", () => {
    const patches = arabicPatches(
      { links: [{ _key: "k1", label: text("About") }] },
      { links: [{ _key: "k1", label: text("About", "من نحن") }] },
    );
    expect(patches.set).toEqual({ 'links[_key=="k1"].label.ar': "من نحن" });
  });

  it("finds a field whose key moved by its English, as the footer's links did", () => {
    const patches = arabicPatches(
      { links: [{ _key: "k5", label: text("Articles") }] },
      {
        links: [
          { _key: "k4", label: text("Articles", "المقالات") },
          { _key: "k5", label: text("Contact", "تواصل") },
        ],
      },
    );
    expect(patches.set).toEqual({ 'links[_key=="k5"].label.ar': "المقالات" });
  });

  it("lists a field production has and the seed never did", () => {
    const patches = arabicPatches(
      { notes: [{ _key: "new", note: text("Added in the Studio") }] },
      { notes: [] },
    );
    expect(patches.added).toEqual(['notes[_key=="new"].note']);
  });

  it("leaves Arabic already written, and English that is empty", () => {
    const patches = arabicPatches(
      { a: text("Hello", "مرحبًا"), b: text("") },
      { a: text("Hello", "أهلًا"), b: text("", "شيء") },
    );
    expect(patches).toEqual({ set: {}, changed: [], added: [], done: 1 });
  });

  it("matches rich text whatever order the Studio stored its fields in", () => {
    const studio = { _type: "localeBlocks", en: [{ ...block("b1", "Terms") }] };
    const seed = { _type: "localeBlocks", en: [block("b1", "Terms")], ar: [block("a1", "الشروط")] };
    const reordered = {
      ...studio,
      en: [Object.fromEntries(Object.entries(studio.en[0]!).reverse()) as ReturnType<typeof block>],
    };
    expect(arabicPatches({ intro: reordered }, { intro: seed }).set).toEqual({
      "intro.ar": seed.ar,
    });
  });

  it("fills a picture's alt inside an article's English, which the Studio requires", () => {
    const figure = (alt: ReturnType<typeof text>) => ({ _type: "figure", alt, stock: true });
    const production = {
      body: {
        _type: "localeArticle",
        en: [{ _key: "n4", _type: "articleImage", image: { ...figure(text("A garden")) } }],
      },
    };
    const seed = {
      body: {
        _type: "localeArticle",
        en: [{ _key: "n4", _type: "articleImage", image: figure(text("A garden", "حديقة")) }],
        ar: [{ _key: "m4", _type: "articleImage", image: figure(text("A garden", "حديقة")) }],
      },
    };
    const patches = arabicPatches(production, seed);
    expect(Object.keys(patches.set)).toEqual(["body.ar", 'body.en[_key=="n4"].image.alt.ar']);
    expect(patches.set['body.en[_key=="n4"].image.alt.ar']).toBe("حديقة");
  });
});

describe("transaction", () => {
  it("pins each document to the revision the dry run read, and skips those with nothing to set", () => {
    const documents = [
      { production: { _id: "homePage", _rev: "r1" }, patches: { set: { "title.ar": "أ" } } },
      { production: { _id: "faqPage", _rev: "r2" }, patches: { set: {} } },
    ];
    expect(transaction(documents)).toEqual([
      { patch: { id: "homePage", ifRevisionID: "r1", set: { "title.ar": "أ" } } },
    ]);
  });
});
