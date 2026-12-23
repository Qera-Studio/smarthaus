// A question and its answer, shared by /faq, /packages and /about.
import { FAQ_DATA_BUDGET, faqDataSize } from "../../lib/faq-data";
import { list, obj, optional, paragraphs, plain, str, txt, type SchemaField } from "./primitives";

const BRACE = /\{[^}]+\}/;

/**
 * An answer holding a {BRACED} value states a fact nobody has confirmed, so it
 * must carry a note saying what is pending. The note keeps /faq out of search
 * and its structured data unpublished until every one is cleared.
 */
export function faqRule(
  value: { answer?: { en?: string }[]; pending?: string } | undefined,
): true | string {
  const braced = (value?.answer ?? []).some((p) => BRACE.test(p?.en ?? ""));
  if (braced && !value?.pending?.trim()) {
    return "This answer has a {braced} value: say what is pending in the note, or replace it with the confirmed fact.";
  }
  return true;
}

const entry = (extra: SchemaField[]): SchemaField => ({
  ...obj(
    "faqEntry",
    "Question",
    [
      plain("id", "Anchor (stable: it appears in shared links)"),
      str("question", "Question"),
      paragraphs("answer", "Answer"),
      optional(
        txt("pending", "Pending: what still needs confirming", {
          description:
            "Leave empty once every fact in the answer is confirmed. While any question has a note, /faq stays out of search.",
        }),
      ),
      ...extra,
    ],
    "question",
  ),
  validation: (rule) => rule.custom((value) => faqRule(value as never)),
});

export const faqEntry = entry([]);

/**
 * /faq's questions, each with a switch for its FAQPage data: all forty are
 * about 11.5 KB against SEO System §9's 4 KB, so the editor picks.
 */
const structuredEntry = entry([
  {
    name: "structured",
    title: "In the page's FAQPage data",
    description:
      "Handed to search and answer engines as structured data. The ticked questions together must stay within 1.5 KB: the Studio counts them.",
    type: "boolean",
    initialValue: false,
  },
]);

export const faqList = (name: string, title: string) => list(name, title, faqEntry);

export const structuredFaqList = (name: string, title: string) =>
  list(name, title, structuredEntry);

type Text = { en?: string; ar?: string };
type StoredEntry = { question?: Text; answer?: Text[]; structured?: boolean };

/**
 * /faq's ticked questions, as their FAQPage data, must fit FAQ_DATA_BUDGET in
 * each language. Counted in bytes, so the Arabic, two to a letter, is the one
 * that runs out first.
 */
export function faqDataRule(categories: { entries?: StoredEntry[] }[] | undefined): true | string {
  const ticked = (categories ?? [])
    .flatMap((category) => category.entries ?? [])
    .filter((entry) => entry.structured);
  for (const [lang, name] of [
    ["en", "English"],
    ["ar", "Arabic"],
  ] as const) {
    const size = faqDataSize(
      ticked.map((entry) => ({
        question: entry.question?.[lang] ?? "",
        answer: (entry.answer ?? []).map((p) => p[lang] ?? ""),
      })),
    );
    if (size > FAQ_DATA_BUDGET[lang])
      return `In ${name}, the questions ticked for the FAQPage data come to ${size} bytes, over the ${FAQ_DATA_BUDGET[lang]} the page has room for. Untick one, or shorten an answer.`;
  }
  return true;
}

export const closingCta = obj("closing", "Closing prompt", [
  str("heading", "Heading"),
  txt("body", "Body"),
  str("cta", "Button"),
  optional(str("secondary", "Second link")),
]);
