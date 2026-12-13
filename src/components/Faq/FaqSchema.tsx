import { faqData } from "../../lib/faq-data";
import type { FaqCategory } from "../../sanity/types";
import { JsonLd } from "../Schema";

/**
 * FAQPage structured data, built from the same array the page renders — so a
 * question cannot exist in the schema but not on the page, which is the
 * mismatch Google treats as a spam signal.
 *
 * Rendered by /contact, from its questions, and by /faq from the ones ticked
 * for it in the Studio: all forty come to about 11.5 KB against SEO System
 * §9's 4 KB (FAQ_DATA_BUDGET in src/lib/faq-data.ts).
 *
 * WHY IT IS GATED (a page renders it only while it is in search):
 *
 * Google restricted FAQ rich results to government and health sites in 2023,
 * so this markup is not chasing a search snippet. It is here for AEO/GEO — SEO
 * System §18-19 — where answer engines read FAQPage as the cleanest available
 * statement of a question and its answer.
 *
 * It stays off while the page is noindex. Asking a crawler to parse structured
 * data on a page that refuses indexing is a contradictory signal, and the
 * unconfirmed figures are exactly the facts that must not be handed to an
 * answer engine to repeat.
 */
export function FaqSchema({ categories }: { categories: readonly FaqCategory[] }) {
  return <JsonLd data={faqData(categories.flatMap((category) => category.entries))} />;
}
