import {
  DEFAULT_LOCALE,
  HREFLANG,
  LOCALES,
  OG_LOCALE,
  direction,
  isLocale,
  localePath,
  splitLocale,
} from "../locale";

describe("the site's two languages", () => {
  it("are English, the default at the root, and Arabic", () => {
    expect(LOCALES).toEqual(["en", "ar"]);
    expect(DEFAULT_LOCALE).toBe("en");
    expect(HREFLANG).toEqual({ en: "en", ar: "ar" });
    expect(OG_LOCALE).toEqual({ en: "en_AE", ar: "ar_AE" });
  });

  it("knows a language from anything else", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    for (const other of ["fr", "EN", "", undefined, null, 1]) expect(isLocale(other)).toBe(false);
  });

  it("reads Arabic right to left and English left to right", () => {
    expect(direction("ar")).toBe("rtl");
    expect(direction("en")).toBe("ltr");
  });
});

describe("localePath", () => {
  it("leaves every English path as it is", () => {
    for (const path of ["/", "/contact", "/blog/a?b=1#c"])
      expect(localePath(path, "en")).toBe(path);
  });

  it("puts an Arabic page under /ar, the root at /ar itself, keeping its query and fragment", () => {
    expect(localePath("/", "ar")).toBe("/ar");
    expect(localePath("/?x=1", "ar")).toBe("/ar?x=1");
    expect(localePath("/#top", "ar")).toBe("/ar#top");
    expect(localePath("/solutions/cameras", "ar")).toBe("/ar/solutions/cameras");
    expect(localePath("/privacy#cookies", "ar")).toBe("/ar/privacy#cookies");
  });

  it("never prefixes twice", () => {
    for (const path of ["/ar", "/ar/contact", "/ar?x", "/ar#y"])
      expect(localePath(path, "ar")).toBe(path);
  });

  it("leaves what is not a page alone: another site, a number, a fragment, a file", () => {
    for (const path of [
      "https://wa.me/971",
      "//cdn.example/a.png",
      "tel:+971",
      "mailto:a@b.c",
      "#faq",
      "/llms.txt",
      "/hero/brands/tis.svg",
      "/og-image.png?v=2",
    ]) {
      expect(localePath(path, "ar")).toBe(path);
    }
    // A word that only starts like the prefix is still a page.
    expect(localePath("/archive", "ar")).toBe("/ar/archive");
  });
});

describe("splitLocale", () => {
  it("reads the language and the English path from an address", () => {
    expect(splitLocale("/")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/contact")).toEqual({ locale: "en", path: "/contact" });
    expect(splitLocale("/ar")).toEqual({ locale: "ar", path: "/" });
    expect(splitLocale("/ar/")).toEqual({ locale: "ar", path: "/" });
    expect(splitLocale("/ar/blog/a")).toEqual({ locale: "ar", path: "/blog/a" });
    expect(splitLocale("/archive")).toEqual({ locale: "en", path: "/archive" });
  });

  it("drops the /en a prerendered English page is built at", () => {
    expect(splitLocale("/en")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/en/")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/en/pricing")).toEqual({ locale: "en", path: "/pricing" });
    expect(splitLocale("/english")).toEqual({ locale: "en", path: "/english" });
  });
});
