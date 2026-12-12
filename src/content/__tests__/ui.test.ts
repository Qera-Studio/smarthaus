// The interface's words in both languages (src/content/ui.ts). TypeScript
// holds the two tables to one shape; these hold what it cannot: that every
// word is said in its own language, in the site's voice, and passes the same
// claims audit the Studio runs over Sanity's copy.
import { LOCALES, type Locale } from "../../lib/locale";
import { claimProblem } from "../../sanity/claims";
import { ui, type Ui } from "../ui";

/**
 * Arguments for every phrase that takes some, of the kinds it declares. A new
 * phrase without an entry here fails the first test below, so it is checked
 * too.
 */
const SAMPLES: Readonly<Record<string, readonly unknown[][]>> = {
  pageMessage: [["https://smarthaus.ae/pricing"]],
  thanks: [["Amal"], [undefined]],
  callBack: [["+971 4 000 0000"], [undefined]],
  nameLong: [[120]],
  communityLong: [[80]],
  messageLong: [["2,000"]],
  tab: [["Cameras", "Lighting"]],
  pairs: [
    ["Lighting and Cameras", false],
    ["Lighting", true],
  ],
  said: [["Cameras", "Lights on arrival", "a camera sees a car", "the lights come on", "Body."]],
  minRead: [[1], [2], [4], [5]],
  moreIncludes: [[3], [5], [7], [11]],
  minutes: [[1], [2], [4], [5]],
  found: [[0], [1], [2], [3], [10], [11]],
  scrollableNamed: [["Providers"]],
  legalSections: [["Privacy policy"]],
  dayRange: [["Monday", "Friday"]],
  hours: [["Monday to Friday", "9am", "6pm"]],
  clock: [
    [9, "", true],
    [6, ":30", false],
  ],
  // The chat box's: the on-duty staff member's alias, times and days.
  online: [["Sara"]],
  awayNow: [["Sara"]],
  title: [["Sara"]],
  status: [["6pm"]],
  statusAway: [["9am tomorrow"]],
  hello: [["Sara"]],
  hereToday: [["6pm"]],
  backAt: [["9am tomorrow"]],
  when: [
    ["9am", 0, "Monday"],
    ["9am", 1, "Monday"],
    ["9am", 3, "Monday"],
  ],
  awayTitle: [["Sara", "9am tomorrow"]],
  awaySub: [["Sara"]],
  sentAt: [["15:03"]],
  seenBy: [["Sara", "15:03"]],
  keep: [["Sara"]],
  waText: [["Sara", "AB12CD"]],
  doneWhatsapp: [["Sara"]],
  doneEmail: [["Sara"]],
  declined: [["Sara"]],
  subject: [["Sara"]],
  body: [["Sara", "Yes, we install there."]],
};

type Leaf = { path: string; value: string };

/** Every string in a table, each phrase said with every sample it has. */
function leaves(value: unknown, path = ""): Leaf[] {
  if (typeof value === "string") return [{ path, value }];
  if (typeof value === "function") {
    const name = path.split(".").pop()!;
    return (SAMPLES[name] ?? []).flatMap((args, i) =>
      leaves((value as (...a: unknown[]) => unknown)(...args), `${path}(${i})`),
    );
  }
  if (Array.isArray(value)) return value.flatMap((item, i) => leaves(item, `${path}[${i}]`));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      leaves(item, path ? `${path}.${key}` : key),
    );
  return [];
}

/** Every key's path and the kind of value it holds. */
function shape(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return [`${path}: array`];
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      shape(item, path ? `${path}.${key}` : key),
    );
  return [`${path}: ${typeof value}`];
}

const functions = (value: unknown, path = ""): string[] =>
  typeof value === "function"
    ? [path.split(".").pop()!]
    : value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value).flatMap(([key, item]) =>
          functions(item, path ? `${path}.${key}` : key),
        )
      : [];

const ARABIC = /[؀-ۿ]/;
/** The Arabic table's own Latin: the brand's name, and the toggle's English. */
const LATIN_IN_ARABIC = new Set(["intl", "otherLanguage.name", "otherLanguage.locale"]);
/** Examples of what to type, a number and an address: the same in either language. */
const EXAMPLES = new Set(["chat.capture.placeholderWhatsapp", "chat.capture.placeholderEmail"]);

describe("the interface's words", () => {
  it("has samples for every phrase that takes arguments, so each one is said here", () => {
    for (const locale of LOCALES) {
      for (const name of functions(ui(locale)))
        expect([locale, name, name in SAMPLES]).toEqual([locale, name, true]);
    }
  });

  it("has the same keys, of the same kinds, in both languages", () => {
    expect(shape(ui("ar"))).toEqual(shape(ui("en")));
  });

  it("has nothing empty in either language", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale))) {
        expect([locale, path, value.trim().length > 0]).toEqual([locale, path, true]);
      }
    }
  });

  it("says every Arabic word in Arabic, with Latin only for the brand's name", () => {
    for (const { path, value } of leaves(ui("ar"))) {
      if (LATIN_IN_ARABIC.has(path) || EXAMPLES.has(path)) continue;
      expect([path, ARABIC.test(value)]).toEqual([path, true]);
      // A phrase's output carries the English samples it was given.
      if (path.includes("(")) continue;
      expect([path, value.replace(/Smarthaus/g, "")]).not.toEqual([
        path,
        expect.stringMatching(/[A-Za-z]/),
      ]);
    }
  });

  it("leaves no Arabic string the same as its English", () => {
    const en = new Map(leaves(ui("en")).map(({ path, value }) => [path, value]));
    for (const { path, value } of leaves(ui("ar")))
      if (!EXAMPLES.has(path)) expect([path, value]).not.toEqual([path, en.get(path)]);
  });

  it("speaks in the site's voice: no em dash and no exclamation mark", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale))) {
        expect([locale, path, value]).not.toEqual([locale, path, expect.stringMatching(/[—!！]/)]);
      }
    }
  });

  it("passes the claims audit the Studio runs, in both languages", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale)))
        expect([locale, path, claimProblem(value)]).toEqual([locale, path, null]);
    }
  });
});

describe("the toggle's words", () => {
  it.each<[Locale, Locale, RegExp]>([
    ["en", "ar", ARABIC],
    ["ar", "en", /^English$/],
  ])("on a %s page offers %s, named in itself", (locale, other, script) => {
    const { otherLanguage } = ui(locale);
    expect(otherLanguage.locale).toBe(other);
    expect(otherLanguage.name).toMatch(script);
  });
});

describe("how Arabic is written", () => {
  const ar: Ui = ui("ar");

  it("writes dates and figures in Western digits, as Shivanshu chose", () => {
    expect(ar.intl).toMatch(/-u-nu-latn$/);
    expect(
      new Intl.DateTimeFormat(ar.intl, { day: "numeric", month: "long", year: "numeric" }).format(
        new Date("2026-12-04T12:00:00Z"),
      ),
    ).toMatch(/4 .* 2026/);
  });

  it("keeps a visitor's name and number apart from the sentence round it", () => {
    // A Latin name or a phone number inside Arabic would otherwise take the
    // full stop or the words beside it into its own direction.
    expect(ar.form.thanks("Amal")).toContain("⁨Amal⁩");
    expect(ar.form.callBack("+971 4 000 0000")).toContain("⁨+971 4 000 0000⁩");
    expect(ar.form.thanks(undefined)).not.toContain("⁨");
    expect(ar.form.callBack(undefined)).not.toContain("⁨");
  });

  it("counts articles as Arabic counts: none, one, two, a few, many", () => {
    expect([0, 1, 2, 3, 10, 11].map(ar.blog.found)).toEqual([
      "لا توجد مقالات",
      "عُثر على مقال واحد",
      "عُثر على مقالين",
      "عُثر على 3 مقالات",
      "عُثر على 10 مقالات",
      "عُثر على 11 مقالًا",
    ]);
  });

  it("gives two minutes the dual, and three to ten the plural", () => {
    expect([1, 2, 3, 5].map(ar.blog.minutes)).toEqual(["1 دقيقة", "دقيقتان", "3 دقائق", "5 دقائق"]);
    expect([1, 2, 4].map(ar.blog.minRead)).toEqual([
      "قراءة في 1 دقيقة",
      "قراءة في دقيقتين",
      "قراءة في 4 دقائق",
    ]);
  });

  it("tells morning from evening on the clock", () => {
    expect(ar.clock(9, "", true)).toBe("9 صباحًا");
    expect(ar.clock(6, ":30", false)).toBe("6:30 مساءً");
  });

  it("names every day of the week, and every tag and interest the English has", () => {
    const en = ui("en");
    expect(Object.keys(ar.days)).toEqual(Object.keys(en.days));
    expect(Object.keys(ar.tags)).toEqual(Object.keys(en.tags));
    expect(Object.keys(ar.interests)).toEqual(Object.keys(en.interests));
    expect(Object.keys(ar.navLinks)).toEqual(Object.keys(en.navLinks));
  });
});
