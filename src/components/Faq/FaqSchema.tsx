import { faqData, withinBudget } from "../../lib/faq-data";
import type { Locale } from "../../lib/locale";
import type { FaqCategory } from "../../sanity/types";
import { JsonLd } from "../Schema";

/**
 * FAQPage structured data from the same array the page renders, so schema and
 * page cannot disagree (a spam signal to Google). For answer engines
 * (SEO System §18-19), not rich results. /faq carries only the questions
 * ticked for it. Either page's go in, in order, up to the page's language's
 * FAQ_DATA_BUDGET (src/lib/faq-data.ts), and none at all leaves no block.
 *
 * Rendered only while the page is in search, and never with a question still
 * pending: unconfirmed figures must not be handed to an answer engine.
 */
export function FaqSchema({
  categories,
  locale,
}: {
  categories: readonly FaqCategory[];
  locale: Locale;
}) {
  const entries = withinBudget(
    categories.flatMap((category) => category.entries).filter((entry) => !entry.pending),
    locale,
  );
  return entries.length > 0 ? <JsonLd data={faqData(entries)} /> : null;
}
