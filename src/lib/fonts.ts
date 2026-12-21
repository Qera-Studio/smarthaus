import localFont from "next/font/local";

// The site's two faces, in one place, because two documents wear them: the
// layout every page shares, and the 404 for an address no page answers
// (src/app/global-not-found.tsx), which has its own <html>.
//
// Self-hosted (row 199): next/font/google writes an @font-face for every
// subset Google serves, whatever `subsets` says, and five of them were for
// scripts the site never writes (Manrope's Cyrillic, Greek and Vietnamese,
// Readex Pro's Vietnamese). These are the faces the site used, Google's own
// files (Manrope v23, Readex Pro v27) with Google's unicode-ranges (the Arabic
// one cut to what its file draws, below), in src/fonts/ beside their OFL texts.
// One call per file, since a call's declarations go to every file in it; a
// call's family is its constant's name, so the others in a family declare that
// name. Font loader values must be literals, hence the repeated ranges.
// src/styles/__tests__/fonts.test.ts holds the list.
//
// The fallbacks are written in globals.scss with the metrics next/font gave
// them, since next/font/local measures its own and they differ.

const Manrope = localFont({
  src: "../fonts/manrope-latin.woff2",
  variable: "--font-sans",
  weight: "200 800",
  adjustFontFallback: false,
  fallback: ["Manrope Fallback"],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const ManropeLatinExt = localFont({
  src: "../fonts/manrope-latin-ext.woff2",
  weight: "200 800",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Manrope" },
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

// The Arabic face (2.1.0, Shivanshu's pick). Only Arabic pages use it
// (globals.scss: an Arabic page's body, and the 404's Arabic line), so it is
// never preloaded: an English page never asks for it, and an Arabic one finds
// it through its stylesheet. It has Latin faces too, so on an Arabic page it
// draws the Latin as well (the brand's name, a phone number; measured
// 2026-12-21: every Latin text on /ar is Readex Pro).
//
// Its range is shorter than Google's, which also lists Arabic's rarer blocks
// (the mathematical alphabets alone are fifty entries): this file has no glyph
// in any of them, so listing them only grew the stylesheet. fonts.test.ts reads
// the file and fails if a glyph falls outside the range.
const ReadexPro = localFont({
  src: "../fonts/readex-pro-arabic.woff2",
  variable: "--font-arabic",
  weight: "160 700",
  preload: false,
  adjustFontFallback: false,
  fallback: ["Readex Pro Fallback"],
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0600-06FF, U+0750-077F, U+200C-200E, U+2010-2011, U+FB50-FDFF",
    },
  ],
});

const ReadexProLatinExt = localFont({
  src: "../fonts/readex-pro-latin-ext.woff2",
  weight: "160 700",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "ReadexPro" },
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const ReadexProLatin = localFont({
  src: "../fonts/readex-pro-latin.woff2",
  weight: "160 700",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "ReadexPro" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

/** The classes that define both faces' variables, for an <html>. */
export const FONT_VARIABLES = `${Manrope.variable} ${ReadexPro.variable}`;

// The faces that only add a range to a family. next/font needs each call
// assigned to a constant and TypeScript refuses one nothing reads, so they are
// listed here; never applied to an element.
export const RANGE_FACES = [ManropeLatinExt, ReadexProLatinExt, ReadexProLatin];
