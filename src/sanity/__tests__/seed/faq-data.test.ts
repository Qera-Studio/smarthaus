import { seedDoc } from "../../../../sanity/seed";
import {
  FAQ_DATA_BUDGET,
  markedUp,
  SOLUTION_FAQ_BUDGET,
  type FaqText,
} from "../../../lib/faq-data";
import { LOCALES, type Locale } from "../../../lib/locale";
import { SOLUTION_SLUGS } from "../../content";
import type { AboutPage, ContactPage, FaqPage, SolutionPage } from "../../types";

type Question = FaqText & { pending?: string };

/** Every page with a FAQPage, and its questions as the page hands them over. */
function pages(locale: Locale): [string, Question[], Record<Locale, number>][] {
  const faq = seedDoc("faqPage", locale) as FaqPage;
  const contact = seedDoc("contactPage", locale) as ContactPage;
  const about = seedDoc("aboutPage", locale) as AboutPage;
  return [
    ["/faq", faq.categories.flatMap((c) => c.entries).filter((e) => e.structured), FAQ_DATA_BUDGET],
    [
      "/contact",
      contact.faqs.map(({ question, answer }) => ({ question, answer: [answer] })),
      FAQ_DATA_BUDGET,
    ],
    ["/about", about.faqs, FAQ_DATA_BUDGET],
    ...SOLUTION_SLUGS.map((slug): [string, Question[], Record<Locale, number>] => [
      `/solutions/${slug}`,
      (seedDoc(`solution-${slug}`, locale) as SolutionPage).faqs,
      SOLUTION_FAQ_BUDGET,
    ]),
  ];
}

// Google asks that a question repeated across a site be marked up once
// (row 237). The solution pages share theirs last, past their budget.
describe.each(LOCALES)("the FAQPage questions in %s", (locale) => {
  const marked = pages(locale).map(
    ([path, questions, budgets]) =>
      [path, markedUp(questions, locale, budgets).map((q) => q.question)] as const,
  );

  it("never mark up one question on two pages", () => {
    const first = new Map<string, string>();
    for (const [path, questions] of marked)
      for (const question of questions) {
        expect({ question, on: first.get(question) ?? path }).toEqual({ question, on: path });
        first.set(question, path);
      }
  });

  it("give every solution page at least one of its own", () => {
    for (const [path, questions] of marked.filter(([path]) => path.startsWith("/solutions/")))
      expect({ path, count: questions.length > 0 }).toEqual({ path, count: true });
  });
});
