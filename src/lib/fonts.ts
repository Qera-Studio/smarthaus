import { preload } from "react-dom";
import type { Locale } from "./locale";

// The faces are @font-face rules in globals.scss, their files in public/fonts/.
// What is preloaded is the language's: an English page draws its first screen
// in Manrope's Latin, an Arabic page in Readex Pro's Arabic and Latin, and a
// face found only through the stylesheet swaps in late and moves the text
// (/ar measured a layout shift of 0.13 with Manrope preloaded in its place).
// next/font preloads by module, and one layout serves both languages.
// src/styles/__tests__/fonts.test.ts holds each file to a face.

/** The files each language's first screen is drawn with. */
export const FONT_PRELOADS: Record<Locale, readonly string[]> = {
  en: ["/fonts/manrope-latin.8bd97e6b.woff2"],
  ar: ["/fonts/readex-pro-arabic.1a432d26.woff2", "/fonts/readex-pro-latin.87022255.woff2"],
};

/**
 * Preloads them, called while a server component renders: React writes each
 * once, first in <head>. A <link rel="preload"> rendered instead was written
 * twice, since React turns it into a hint and then writes the element too.
 * Fonts are fetched without credentials.
 */
export const preloadFonts = (locale: Locale) => {
  for (const href of FONT_PRELOADS[locale]) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "" });
  }
};
