/**
 * The footer's "Ask your AI" links (2.1.0, Shivanshu, 2026-12-12): each opens
 * an assistant in a new tab with the question already typed. The heading and
 * the question are content (siteSettings.footer in Sanity, both languages);
 * which assistants, and how each takes a typed question, are code.
 *
 * Plain links: no script, no CSP change, and nothing reaches an assistant
 * unless the visitor presses one. Each address is checked by hand to take the
 * question before it ships (docs/updates/2.1.0.md). Gemini is left out: its
 * own address takes no typed question, so Google's AI Mode stands in.
 *
 * The icons are PLACEHOLDERS, a letter each, in public/ai/: Shivanshu supplies
 * the real ones, which replace the files under the same names.
 */
export type Assistant = { readonly id: string; readonly name: string; readonly prefix: string };

export const ASSISTANTS: readonly Assistant[] = [
  { id: "chatgpt", name: "ChatGPT", prefix: "https://chatgpt.com/?q=" },
  { id: "claude", name: "Claude", prefix: "https://claude.ai/new?q=" },
  { id: "perplexity", name: "Perplexity", prefix: "https://www.perplexity.ai/search?q=" },
  { id: "google", name: "Google AI Mode", prefix: "https://www.google.com/search?udm=50&q=" },
];

/** The assistant's address with the question typed in. */
export const askHref = (assistant: Assistant, question: string) =>
  assistant.prefix + encodeURIComponent(question);
