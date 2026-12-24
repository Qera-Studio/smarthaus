/**
 * @jest-environment node
 */
import { localize, pictureFromRef } from "../localize";

const REF = "image-0123abcd4567ef89-1152x451-png";

describe("pictureFromRef", () => {
  it("reads the CDN url and the size from the asset id, with no second query", () => {
    expect(pictureFromRef(REF)).toEqual({
      src: expect.stringMatching(
        /^https:\/\/cdn\.sanity\.io\/images\/[^/]*\/[^/]+\/0123abcd4567ef89-1152x451\.png$/,
      ),
      width: 1152,
      height: 451,
    });
  });

  it("serves the project and dataset the build reads", () => {
    const { src } = pictureFromRef(REF);
    const [, , , , project, dataset] = src.split("/");
    expect(project).toBe(process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "");
    expect(dataset).toBe(process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production");
  });

  it.each(["file-abc-pdf", "image-xyz", "image-0123-12x-png", ""])(
    "refuses %p, which is not an image asset id",
    (ref) => {
      expect(() => pictureFromRef(ref)).toThrow("not an image asset id");
    },
  );
});

describe("localize", () => {
  it("turns copy into its English text", () => {
    expect(localize({ _type: "localeString", en: "Lighting", ar: "إضاءة" })).toBe("Lighting");
    expect(localize({ _type: "localeText", en: "A paragraph." })).toBe("A paragraph.");
  });

  it("turns copy into its Arabic on an /ar page, or its English while the Arabic is missing", () => {
    expect(localize({ _type: "localeString", en: "Lighting", ar: "إضاءة" }, "ar")).toBe("إضاءة");
    expect(localize({ _type: "localeString", en: "Lighting", ar: "" }, "ar")).toBe("Lighting");
    expect(localize({ _type: "localeText", en: "A paragraph." }, "ar")).toBe("A paragraph.");
    const en = [{ _type: "block", _key: "a", children: [] }];
    const ar = [{ _type: "block", _key: "a", children: [{ _type: "span", text: "س" }] }];
    expect(localize({ _type: "localeBlocks", en, ar }, "ar")).toBe(ar);
    expect(localize({ _type: "localeBlocks", en, ar: [] }, "ar")).toBe(en);
  });

  it("gives an article's pictures their words in the page's language, in whichever text", () => {
    const image = {
      _type: "figure",
      asset: { _type: "reference", _ref: REF },
      alt: { _type: "localeString", en: "A panel", ar: "لوحة" },
    };
    const text = (words: string) => [
      { _type: "block", _key: "p", children: [{ _type: "span", text: words }] },
      {
        _type: "articleImage",
        _key: "i",
        image,
        caption: { _type: "localeString", en: "Wired", ar: "موصول" },
      },
    ];
    const article = { _type: "localeArticle", en: text("Hello"), ar: text("مرحبا") };
    const [para, picture] = localize(article, "ar") as Record<string, unknown>[];
    expect(para).toEqual(text("مرحبا")[0]);
    expect(picture).toMatchObject({ _key: "i", image: { alt: "لوحة" }, caption: "موصول" });
    expect((localize(article) as Record<string, unknown>[])[1]).toMatchObject({
      image: { alt: "A panel" },
      caption: "Wired",
    });
  });

  it("gives empty copy as an empty string, never undefined", () => {
    expect(localize({ _type: "localeString" })).toBe("");
  });

  it("hands rich text over untouched, keys and all, for its renderer", () => {
    const blocks = [
      { _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text: "x" }] },
    ];
    expect(localize({ _type: "localeBlocks", en: blocks })).toBe(blocks);
    expect(localize({ _type: "localeBlocks" })).toEqual([]);
  });

  it("turns a picture into src, size and alt", () => {
    expect(
      localize({
        _type: "figure",
        asset: { _type: "reference", _ref: REF },
        alt: { _type: "localeString", en: "TIS" },
      }),
    ).toMatchObject({ width: 1152, height: 451, alt: "TIS" });
  });

  it("gives a picture stored without an alt an empty one (the Studio refuses to publish it)", () => {
    expect(localize({ _type: "figure", asset: { _ref: REF } })).toMatchObject({ alt: "" });
  });

  it("keeps the stock mark only while it is set", () => {
    const picture = { _type: "figure", asset: { _ref: REF } };
    expect(localize({ ...picture, stock: true })).toMatchObject({ stock: true });
    expect(localize({ ...picture, stock: false })).not.toHaveProperty("stock");
  });

  it("refuses a picture with nothing uploaded, rather than rendering a broken image", () => {
    expect(() => localize({ _type: "figure", alt: { _type: "localeString", en: "x" } })).toThrow(
      "no image uploaded",
    );
  });

  // The Studio's Remove leaves {_type, alt}: the page goes back to one picture
  // rather than failing its build.
  it("leaves out a second picture that was removed, whose words stay behind", () => {
    const alt = { _type: "localeString", en: "x" };
    const image = { _type: "figure", asset: { _ref: REF }, alt };
    for (const removed of [{ _type: "figure", alt }, { _type: "figure" }, null]) {
      const page = localize({ image, secondImage: removed });
      expect(page).toEqual({ image: expect.objectContaining({ alt: "x" }) });
    }
    expect(localize({ image, secondImage: image })).toHaveProperty("secondImage.alt", "x");
    expect(() => localize({ image: { _type: "figure", alt } })).toThrow("no image uploaded");
  });

  it("drops Sanity's bookkeeping and keeps when the document was last edited", () => {
    expect(
      localize({
        _id: "homePage",
        _type: "homePage",
        _rev: "r1",
        _createdAt: "2026-01-01T00:00:00Z",
        _updatedAt: "2026-11-11T08:00:00Z",
        title: { _type: "localeString", en: "Home" },
      }),
    ).toEqual({ updatedAt: "2026-11-11T08:00:00Z", title: "Home" });
  });

  it("walks lists and nested objects, dropping each item's key and type", () => {
    expect(
      localize({
        stats: {
          items: [
            { _key: "k0", _type: "stat", value: "150+", label: { _type: "localeString", en: "a" } },
            { _key: "k1", _type: "stat", value: "90%", label: { _type: "localeString", en: "b" } },
          ],
        },
      }),
    ).toEqual({
      stats: {
        items: [
          { value: "150+", label: "a" },
          { value: "90%", label: "b" },
        ],
      },
    });
  });

  it("passes plain values through", () => {
    expect(localize("x")).toBe("x");
    expect(localize(3)).toBe(3);
    expect(localize(false)).toBe(false);
    expect(localize(null)).toBeNull();
    expect(localize(undefined)).toBeUndefined();
  });
});

describe("a stored link the site may not follow", () => {
  const blocks = (href: string) => [
    {
      _type: "block",
      _key: "p",
      markDefs: [{ _type: "link", _key: "l", href }],
      children: [{ _type: "span", text: "here", marks: ["l"] }],
    },
  ];

  it("never reaches a page from a link field, at any depth or under any link name", () => {
    for (const [key, href] of [
      ["href", "javascript:alert(1)"],
      ["mapsUrl", "data:text/html,<script>alert(1)</script>"],
      ["parentHref", "//evil.example"],
      ["helperHref", "http://smarthaus.ae"],
    ] as const) {
      expect(() => localize({ footer: { links: [{ label: "Go", [key]: href }] } })).toThrow(
        `Sanity: "${href}" is not a link the site follows`,
      );
    }
  });

  it("never reaches a page from rich text's links, in a legal body or an article, in either language", () => {
    const bad = blocks("javascript:alert(1)");
    for (const type of ["localeBlocks", "localeArticle"]) {
      expect(() => localize({ _type: type, en: bad })).toThrow("is not a link the site follows");
      expect(() => localize({ _type: type, en: blocks("/contact"), ar: bad }, "ar")).toThrow(
        "is not a link the site follows",
      );
    }
  });

  it("passes every link the site follows through as it is", () => {
    expect(
      localize({
        href: "/privacy#cookies",
        mapsUrl: "https://maps.app.goo.gl/x",
        creditHref: "mailto:hello@smarthaus.ae",
        linkHref: "tel:+971509197968",
      }),
    ).toEqual({
      href: "/privacy#cookies",
      mapsUrl: "https://maps.app.goo.gl/x",
      creditHref: "mailto:hello@smarthaus.ae",
      linkHref: "tel:+971509197968",
    });
    const fine = blocks("https://wa.me/971509197968");
    expect(localize({ _type: "localeBlocks", en: fine })).toBe(fine);
    expect(localize({ _type: "localeArticle", en: fine })).toEqual(fine);
  });

  it("hands back rich text with no text yet as an empty list, with nothing to check", () => {
    expect(localize({ _type: "localeBlocks" })).toEqual([]);
    expect(localize({ _type: "localeArticle" }, "ar")).toEqual([]);
  });

  it("checks a link held per language once it is that language's", () => {
    expect(
      localize({ href: { _type: "localeString", en: "/contact", ar: "/ar/contact" } }, "ar"),
    ).toEqual({
      href: "/ar/contact",
    });
    expect(() =>
      localize(
        { href: { _type: "localeString", en: "/contact", ar: "javascript:alert(1)" } },
        "ar",
      ),
    ).toThrow("is not a link the site follows");
  });
});
