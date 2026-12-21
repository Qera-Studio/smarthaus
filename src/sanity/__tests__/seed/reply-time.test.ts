/**
 * @jest-environment node
 */
import { SEED } from "../../../../sanity/seed";
import { arabicFile } from "../../../../sanity/seed/ar";
import { ui } from "../../../content/ui";

/**
 * Every website enquiry gets a reply within 6 hours (Shivanshu, 2026-12-21,
 * final), and every place that asks for one or thanks for one says so, in both
 * languages. Until then they promised a call "during business hours", which
 * left an enquiry sent on a Saturday night waiting for Monday.
 */
const PROMISE = { en: /within 6 hours/, ar: /خلال 6 ساعات/ };
/** What the promise replaced, and "free", which nothing says of the visit. */
const GONE = { en: /business hours|usually|\bfree\b/i, ar: /ساعات العمل|عادةً|مجان/ };

/** Any other time a line could give for an answer. */
const ANOTHER_TIME = {
  en: /straight away|right away|immediately|at once|first thing|morning|soon|shortly|today|tomorrow|within|\d/i,
  ar: /فور|حالًا|أول الصباح|صباح|قريب|اليوم|غد|خلال|\d/,
};

/** The English at a path the Arabic files name, "enquiry.standfirst". */
function english(id: string, path: string): string {
  const found = SEED.find((entry) => entry.id === id);
  if (!found) throw new Error(`no ${id} in the seed`);
  return path
    .split(".")
    .reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], found.value) as string;
}

const SOLUTIONS = SEED.map(({ id }) => id).filter((id) => id.startsWith("solution-"));
const PLACES: [string, string][] = [
  ["homePage", "enquiry.standfirst"],
  ...SOLUTIONS.map((id): [string, string] => [id, "enquiry.standfirst"]),
  ["contactPage", "standfirst"],
  ["contactPage", "seo.description"],
  ["visitPage", "confirmNote"],
];

describe("the reply within 6 hours", () => {
  it("is on all eight solution pages, so none is missed below", () => {
    expect(SOLUTIONS).toHaveLength(8);
  });

  it.each(PLACES)("is promised by %s, %s", (id, path) => {
    const said = { en: english(id, path), ar: arabicFile(id)[path] };
    expect(said.en).toMatch(PROMISE.en);
    expect(said.ar).toMatch(PROMISE.ar);
    expect(said.en).not.toMatch(GONE.en);
    expect(said.ar).not.toMatch(GONE.ar);
  });

  it.each(["en", "ar"] as const)("is in every thanks for an enquiry (%s)", (locale) => {
    const { form, visit, heroLead } = ui(locale);
    for (const said of [
      form.callBack("+971 50 123 4567"),
      form.callBack(undefined),
      visit.doneByCall("+971 50 123 4567"),
      visit.doneByEmail("amal@example.com"),
      heroLead.done,
    ]) {
      expect(said).toMatch(PROMISE[locale]);
      expect(said).not.toMatch(GONE[locale]);
    }
  });

  it("is a call or a message where there is a number, since six hours can fall at night", () => {
    for (const said of [ui("en").form.callBack("1"), ui("en").visit.doneByCall("1")])
      expect(said).toContain("call or message you on");
    for (const said of [ui("ar").form.callBack("1"), ui("ar").visit.doneByCall("1")])
      expect(said).toContain("سنتصل بك أو نراسلك");
  });

  // Two that are not an enquiry's thanks: a send that failed offers WhatsApp,
  // and the chat box takes a question out of hours. They said "straight away"
  // and "first thing" until 2026-12-21, two more times beside the 6 hours.
  it.each(["en", "ar"] as const)("has no other time beside it (%s)", (locale) => {
    const { form, chat } = ui(locale);
    for (const said of [form.pickUp, chat.awaySub("Sara")])
      expect(said).not.toMatch(ANOTHER_TIME[locale]);
  });

  it("knows the times those two lines gave", () => {
    for (const said of ["we’ll pick it up straight away.", "Sara will answer it first thing."])
      expect(said).toMatch(ANOTHER_TIME.en);
    for (const said of ["وسنتابعه فورًا.", "وسيصلك الرد من سارة أول الصباح."])
      expect(said).toMatch(ANOTHER_TIME.ar);
  });
});
