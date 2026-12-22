/**
 * FAQPage structured data, built in one place for the page that renders it and
 * the Studio rule that sizes it, so the two can never count differently.
 */
import { jsonLdBytes } from "../components/Schema/JsonLd";
import type { Locale } from "./locale";

/**
 * The most a page's FAQPage may take, in bytes, in each language. SEO System
 * §9 keeps a page's JSON-LD under 4 KB, and the rest of an Arabic page is the
 * heavier, two bytes to a letter: about 2.8 KB on /ar/faq, 2.5 KB on /faq.
 * `e2e/metadata.spec.ts` measures every page in the sitemap against the 4 KB.
 * ponytail: sized on the SEO text as it is; Arabic at its full 60 and 160
 * characters leaves /ar/contact 1,120, which the e2e would catch.
 */
export const FAQ_DATA_BUDGET: Record<Locale, number> = { en: 1400, ar: 1200 };

/**
 * A solution page's, smaller: its Service node and the rest leave 1,075 bytes
 * at least in English and 672 in Arabic on the seed (row 237). Its first
 * questions are its own; the ones every solution page shares come last, past it.
 */
export const SOLUTION_FAQ_BUDGET: Record<Locale, number> = { en: 1000, ar: 650 };

export type FaqText = { question: string; answer: readonly string[] };

/** An answer's paragraphs as one line, placeholder braces stripped. */
export function plainText(answer: readonly string[]): string {
  return answer.join(" ").replace(/[{}]/g, "");
}

export function faqData(entries: readonly FaqText[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: plainText(entry.answer) },
    })),
  };
}

/** How many bytes the FAQPage for these entries comes to, as it is sent. */
export function faqDataSize(entries: readonly FaqText[]): number {
  return jsonLdBytes(faqData(entries));
}

/**
 * The entries, in order, while the FAQPage stays within the budget: /contact's
 * are not ticked, so a longer answer drops its last question, not the 4 KB.
 */
export function withinBudget<T extends FaqText>(
  entries: readonly T[],
  locale: Locale,
  budgets: Record<Locale, number> = FAQ_DATA_BUDGET,
): T[] {
  const kept: T[] = [];
  for (const entry of entries) {
    if (faqDataSize([...kept, entry]) > budgets[locale]) break;
    kept.push(entry);
  }
  return kept;
}

/**
 * The questions a page's FAQPage carries: never one still pending, since an
 * unconfirmed figure must not reach an answer engine, then in order within the
 * page's budget. FaqSchema renders these, and the seed test holds them unique.
 */
export function markedUp<T extends FaqText & { pending?: string }>(
  entries: readonly T[],
  locale: Locale,
  budgets?: Record<Locale, number>,
): T[] {
  return withinBudget(
    entries.filter((entry) => !entry.pending),
    locale,
    budgets,
  );
}
