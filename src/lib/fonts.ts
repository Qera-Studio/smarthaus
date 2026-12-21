import localFont from "next/font/local";

// The site's two faces, for the two documents that wear them: the layout and
// the global 404 (src/app/global-not-found.tsx), which has its own <html>.
//
// Self-hosted: next/font/google declares every subset Google serves, whatever
// `subsets` says, five of them for scripts the site never writes. Google's own
// files (Manrope v23, Readex Pro v27) and unicode-ranges, in src/fonts/ beside
// their OFL texts. One call per file, since a call's declarations go to every
// file in it; a call's family is its constant's name, so the others in a family
// declare that name. Loader values must be literals, hence the repeated ranges.
// src/styles/__tests__/fonts.test.ts holds the list.
//
// The fallbacks are in globals.scss with the metrics next/font gave them, since
// next/font/local measures its own and they differ.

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

// The Arabic face, only on Arabic pages (an Arabic body, the 404's Arabic line),
// so never preloaded. Its Latin faces draw those pages' Latin too (the brand's
// name, a phone number). Its range drops Google's rarer Arabic blocks, where
// this file has no glyph; fonts.test.ts fails if a glyph falls outside it.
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
