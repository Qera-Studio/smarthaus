import { seedDoc } from "../../../../sanity/seed";
import { fullTitle } from "../../../lib/metadata";
import { claimProblem } from "../../claims";
import { seoRule } from "../../schema/seo";
import type { Seo } from "../../types";

/**
 * The titles in the words people search for, the company's name last, as
 * Shivanshu approved them: the home, garage and FAQ titles on 2026-12-19
 * (checklist 136), the wall controller's title and description on 2026-12-20
 * (129). They go into production word for word, so they are pinned word for
 * word, as a search result shows them.
 */
const seo = (id: string, locale: string) => (seedDoc(id, locale) as { seo: Seo }).seo;

const TITLES = {
  homePage: [
    "Smart Home Automation and Security in Dubai | Smarthaus",
    "أتمتة المنزل الذكي والأمن في دبي | Smarthaus",
  ],
  faqPage: [
    "Smart home questions: cost, visits and care | Smarthaus",
    "أسئلة المنزل الذكي: التكلفة والزيارات والرعاية | Smarthaus",
  ],
  "solution-garage": [
    "Automatic garage doors and gates in Dubai | Smarthaus",
    "أبواب المرآب والبوابات الأوتوماتيكية في دبي | Smarthaus",
  ],
  "solution-wall-controller": [
    "Smart home switches and control panels in Dubai | Smarthaus",
    "مفاتيح كهرباء ذكية ولوحات تحكم منزلية في دبي | Smarthaus",
  ],
};

describe.each(Object.entries(TITLES))("%s in search", (id, [english, arabic]) => {
  const en = seo(id, "en");
  const ar = seo(id, "ar");

  it("is titled as approved in both languages, the company's name last and once", () => {
    expect([fullTitle(en), fullTitle(ar)]).toEqual([english, arabic]);
    // The layout adds the name to the pages below it, never to the homepage,
    // which is at its own level: there it is written out, and exact, or the
    // page would show no name while fullTitle() counted one.
    for (const { title, absolute } of [en, ar]) {
      expect(Boolean(absolute)).toBe(id === "homePage");
      expect(title.endsWith(" | Smarthaus")).toBe(id === "homePage");
    }
  });

  it("could be published: both languages inside the length rules, and no claim", () => {
    expect(
      seoRule({
        title: { en: en.title, ar: ar.title },
        description: { en: en.description, ar: ar.description },
        absolute: en.absolute,
        index: true,
      }),
    ).toBe(true);
    for (const words of [en.title, ar.title, en.description, ar.description])
      expect(claimProblem(words)).toBeNull();
  });
});

it("describes the wall controller's page as approved, in both languages", () => {
  expect(seo("solution-wall-controller", "en").description).toBe(
    "Smart switches and panels that run a room’s lights, AC, curtains and music from the wall, no app needed. Planned at a site visit, fitted by our own team.",
  );
  expect(seo("solution-wall-controller", "ar").description).toBe(
    "مفاتيح ولوحات ذكية تتحكم من الجدار في إضاءة الغرفة وتكييفها وستائرها وموسيقاها، دون حاجة إلى تطبيق. نخطط لها معك في زيارة معاينة، ويركّبها فريقنا.",
  );
});
