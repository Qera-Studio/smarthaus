import { faqData, markedUp } from "../../lib/faq-data";
import type { Locale } from "../../lib/locale";
import type { FaqCategory } from "../../sanity/types";
import { JsonLd } from "../Schema";

/**
 * FAQPage structured data from the same array the page renders, so schema and
 * page cannot disagree (a spam signal to Google). For answer engines
 * (SEO System §18-19), not rich results. /faq carries only the questions
 * ticked for it. A page's go in, in order, up to its language's budget
 * (src/lib/faq-data.ts), and none at all leaves no block.
 *
 * Rendered only while the page is in search, and never with a question still
 * pending: unconfirmed figures must not be handed to an answer engine.
 */
export function FaqSchema({
  categories,
  locale,
  budget,
}: {
  categories: readonly FaqCategory[];
  locale: Locale;
  /** A solution page's is SOLUTION_FAQ_BUDGET. */
  budget?: Record<Locale, number>;
}) {
  const entries = markedUp(
    categories.flatMap((category) => category.entries),
    locale,
    budget,
  );
  return entries.length > 0 ? <JsonLd data={faqData(entries)} /> : null;
}
