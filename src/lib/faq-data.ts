/**
 * FAQPage structured data, built in one place for the page that renders it and
 * the Studio rule that sizes it, so the two can never count differently.
 */

/**
 * The most /faq's FAQPage may take. SEO System §9 keeps a page's JSON-LD under
 * 4 KB, and the site's graph and the page's own took 2,266 characters of it on
 * 2026-12-04, so the questions get 1.5 KB and the rest is headroom for edits.
 * `e2e/metadata.spec.ts` measures the whole page against the 4 KB.
 */
export const FAQ_DATA_BUDGET = 1536;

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

/** How many characters the FAQPage for these entries comes to. */
export function faqDataSize(entries: readonly FaqText[]): number {
  return JSON.stringify(faqData(entries)).length;
}
