/**
 * @jest-environment node
 */
import { seedDoc } from "../../../../sanity/seed";
import type { ConsentCopy, LegalDocument, SiteSettings } from "../../types";

/**
 * The privacy policy and the preferences panel both send a visitor to the
 * footer's link by its name. Withdrawing a choice has to be as easy as making
 * it, so the name they give is the one on the link, letter for letter, in both
 * languages: a rename that misses one sends people looking for a link that is
 * not there.
 */
type Span = { text: string; marks?: string[] };
type Block = { children?: Span[] };

describe.each([
  {
    locale: "en",
    name: "Cookies",
    before: "You can change your choice at any time from ",
    after: " in the footer of any page.",
    panel: " Open Cookies in the footer of any page.",
  },
  {
    locale: "ar",
    name: "ملفات تعريف الارتباط",
    before: "يمكنك تغيير اختيارك في أي وقت من خلال رابط ",
    after: " في تذييل أي صفحة.",
    panel: " افتح «ملفات تعريف الارتباط» في تذييل أي صفحة.",
  },
])("the footer's cookies link, in $locale", ({ locale, name, before, after, panel }) => {
  it("goes by one name", () => {
    const { legalLinks } = seedDoc("siteSettings", locale) as SiteSettings;
    const links = legalLinks.filter(({ href }) => href === "/cookie-preferences");
    expect(links.map(({ label }) => label)).toEqual([name]);
  });

  it("is named by the privacy policy as the link has it, once and in bold", () => {
    const { sections } = seedDoc("legal-privacy", locale) as LegalDocument;
    const sentences = sections
      .flatMap(({ body }) => body as unknown as Block[])
      .filter(({ children }) => children?.[0]?.text === before);
    expect(sentences).toHaveLength(1);
    const [, link, rest] = sentences[0]?.children ?? [];
    expect(link).toMatchObject({ text: name, marks: ["strong"] });
    expect(rest?.text.startsWith(after)).toBe(true);
  });

  it("is named by the preferences panel as the link has it", () => {
    const { prefs } = seedDoc("consentCopy", locale) as ConsentCopy;
    expect(prefs.withdraw).toContain(panel);
  });
});
