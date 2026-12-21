/**
 * FAQPage structured data, built in one place for the page that renders it and
 * the Studio rule that sizes it, so the two can never count differently.
 */
import { jsonLdBytes } from "../components/Schema/JsonLd";

/**
 * The most a page's FAQPage may take, in bytes, in each language. SEO System
 * §9 keeps a page's JSON-LD under 4 KB; on /ar/faq, the fullest, the rest takes
 * about 2.6 KB, so the questions get 1,400. `e2e/metadata.spec.ts` measures
 * every page in the sitemap against the 4 KB.
 */
export const FAQ_DATA_BUDGET = 1400;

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
export function withinBudget<T extends FaqText>(entries: readonly T[]): T[] {
  const kept: T[] = [];
  for (const entry of entries) {
    if (faqDataSize([...kept, entry]) > FAQ_DATA_BUDGET) break;
    kept.push(entry);
  }
  return kept;
}
