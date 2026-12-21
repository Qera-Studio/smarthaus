import { SITE_URL } from "../../components/Schema";
import { formatHours } from "../../lib/hours";
import { getFaqPage, getHomePage, getPricingPage, getSettings, routes } from "../../sanity/content";
import type { FaqPage, PricingPage } from "../../sanity/types";

/**
 * /llms.txt, a summary for answer engines (llmstxt.org), built from the same
 * content as the site so it cannot fall out of step: the brand summary and the
 * facts from the site settings, and one line per page that is in search, in
 * that page's own title and description. A noindex page is one the site has
 * said is not ready to be quoted, so it is not listed.
 *
 * Every fact is read from Sanity, none typed here (checklist 94), so the
 * claims audit has seen each one where it was written.
 */
export const dynamic = "force-static";

const COUNTS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/** "a, b, c and d" */
const and = (parts: string[]) =>
  parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

/**
 * Sentence `n` of a FAQ answer's first paragraph, or the whole paragraph
 * without one, found by the entry's stable id.
 */
export function faqSentence(faq: FaqPage, id: string, n?: number): string {
  const entry = faq.categories.flatMap((c) => c.entries).find((e) => e.id === id);
  const answer = entry?.answer[0];
  const sentence = n === undefined ? answer : answer?.split(/(?<=\.)\s+/)[n];
  if (!sentence) throw new Error(`llms.txt: the FAQ has no sentence ${n ?? 0} in "${id}"`);
  return sentence;
}

/**
 * The packages in one line, from the pricing document: how many, that each
 * includes installation (the comparison's "installation" row, when every
 * package has it ticked), and each starting price.
 */
export function packagesLine({ tiers, comparison }: PricingPage): string {
  const row = comparison.flatMap((s) => s.rows).find((r) => r.id === "installation");
  const all = row && row.values.length === tiers.length && row.values.every((v) => v.included);
  const each = all ? `, each with ${row.feature.toLowerCase()} included` : "";
  const count = COUNTS[tiers.length] ?? String(tiers.length);
  const prices = tiers.map((t) => `AED ${t.price.toLocaleString("en-US")} (${t.name})`);
  return `${count} ${tiers.length === 1 ? "package" : "packages"}${each}, starting at ${and(prices)}.`;
}

export async function buildLlmsTxt(): Promise<string> {
  const [{ contact, seo }, { hero }, faq, pricing, pages] = await Promise.all([
    getSettings("en"),
    getHomePage("en"),
    getFaqPage("en"),
    getPricingPage("en"),
    routes().then((all) =>
      Promise.all(all.map(async (r) => ({ path: r.path, doc: await r.load() }))),
    ),
  ]);
  const lines = [
    "# Smarthaus",
    "",
    `> ${seo.llmsSummary}`,
    "",
    "## Facts",
    "",
    `- ${faqSentence(faq, "free-visit", 0)}`,
    `- ${packagesLine(pricing)}`,
    // The FAQ's whole answer, so the area never says more than /faq does. Not
    // the settings' locality, which is the office's city (checklist 184).
    `- Area: ${faqSentence(faq, "where-you-work")}`,
    `- Hours: ${formatHours(contact.hours)}`,
    `- ${faqSentence(faq, "new-company", 1)}`,
    // The hero's proofs that carry a figure: the rating and the projects.
    ...hero.proof.filter((p) => /\d/.test(p)).map((p) => `- ${p}`),
    `- Phone and WhatsApp: ${contact.phoneE164}`,
    `- Email: ${contact.email}`,
    "",
    "## Pages",
    "",
    `Every page is in Arabic too, at the same address under /ar: ${SITE_URL}/ar.`,
    "",
    ...pages
      .filter(({ doc }) => doc.seo.index)
      .map(({ path, doc }) => {
        const page = doc as typeof doc & { seo: { title: string; description: string } };
        const url = path === "/" ? SITE_URL : `${SITE_URL}${path}`;
        return `- [${page.seo.title}](${url}): ${page.seo.description}`;
      }),
  ];
  return `${lines.join("\n")}\n`;
}

export async function GET(): Promise<Response> {
  return new Response(await buildLlmsTxt(), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
