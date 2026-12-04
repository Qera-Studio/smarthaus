// The interface's own words in both languages (2.1.0): what is code's, not
// Sanity's (CLAUDE.md, "What stays in code"): labels for controls, form
// messages, the error pages. Every key in both, which TypeScript holds: the
// Arabic table is typed by the English one.
import type { Locale } from "../lib/locale";

const en = {
  skipLink: "Skip to main content",
  home: "Home",
};

export type Ui = { readonly [K in keyof typeof en]: string };

const ar: Ui = {
  skipLink: "تخطَّ إلى المحتوى الرئيسي",
  home: "الرئيسية",
};

const TABLE: Readonly<Record<Locale, Ui>> = { en, ar };

export const ui = (locale: Locale): Ui => TABLE[locale];
