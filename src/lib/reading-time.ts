import type { Locale } from "./locale";

/**
 * Words a minute: silent reading of English non-fiction (Brysbaert, 2019), and
 * for Arabic the IReST figure (Trauzettel-Klosinski and Dietz, 2012), measured
 * aloud and so generous. An Arabic word carries more, so fewer are read slower.
 */
export const WORDS_PER_MINUTE: Readonly<Record<Locale, number>> = { en: 238, ar: 138 };

/** The longest an article may read (Shivanshu, 2026-11-15): readers rarely give more. */
export const MAX_READ_MINUTES = 5;

type Block = { _type?: string; children?: { text?: unknown }[] };

/**
 * An article's reading time in whole minutes, rounded up, never under one;
 * pictures not counted. Stored and rendered Portable Text alike. Spans are
 * joined first, so a word split by a bold mark is one word.
 */
export function readMinutes(value: unknown, locale: Locale = "en"): number {
  let words = 0;
  if (Array.isArray(value)) {
    for (const node of value as Block[]) {
      if (node._type !== "block") continue;
      const text = (node.children ?? [])
        .map((span) => (typeof span.text === "string" ? span.text : ""))
        .join("");
      words += text.split(/\s+/).filter(Boolean).length;
    }
  }
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE[locale]));
}
