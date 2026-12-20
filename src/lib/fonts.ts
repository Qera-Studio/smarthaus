import localFont from "next/font/local";

// The site's two faces, in one place, because two documents wear them: the
// layout every page shares, and the 404 for an address no page answers
// (src/app/global-not-found.tsx), which has its own <html>.
//
// Self-hosted (row 199): next/font/google writes an @font-face for every
// subset Google serves, whatever `subsets` says, and five of them were for
// scripts the site never writes (Manrope's Cyrillic, Greek and Vietnamese,
// Readex Pro's Vietnamese). These are the faces the site used, Google's own
// files (Manrope v23, Readex Pro v27) with Google's unicode-ranges, in
// src/fonts/ beside their OFL texts. One call per file, since a call's
// declarations go to every file in it; a call's family is its constant's
// name, so the others in a family declare that name. Font loader values must
// be literals, hence the repeated ranges. src/styles/__tests__/fonts.test.ts
// holds the list.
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
      value:
        "U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1",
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
