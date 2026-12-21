import { faqData } from "../../lib/faq-data";
import type { FaqCategory } from "../../sanity/types";
import { JsonLd } from "../Schema";

/**
 * FAQPage structured data from the same array the page renders, so schema and
 * page cannot disagree (a spam signal to Google). For answer engines
 * (SEO System §18-19), not rich results. /faq carries only the questions
 * ticked for it, against a size budget (FAQ_DATA_BUDGET in src/lib/faq-data.ts).
 *
 * Rendered only while the page is in search: unconfirmed figures on a noindex
 * page must not be handed to an answer engine.
 */
export function FaqSchema({ categories }: { categories: readonly FaqCategory[] }) {
  return <JsonLd data={faqData(categories.flatMap((category) => category.entries))} />;
}
