import { Manrope, Readex_Pro } from "next/font/google";

// The site's two faces, in one place, because two documents wear them: the
// layout every page shares, and the 404 for an address no page answers
// (src/app/global-not-found.tsx), which has its own <html>.

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

// The Arabic face (2.1.0, Shivanshu's pick). Only Arabic text uses it
// (globals.scss: an Arabic page's body, and the 404's Arabic line), so it is
// never preloaded: an English page never asks for it, and an Arabic one finds
// it through its stylesheet. No adjusted fallback: next/font's is local Arial
// with no unicode-range, which would take the Latin on an Arabic page (the
// brand's name, a phone number) from Manrope, which comes after it. Readex Pro
// has no basic-Latin face, so Latin falls through to Manrope as it is.
const readex = Readex_Pro({
  variable: "--font-arabic",
  subsets: ["arabic"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

/** The classes that define both faces' variables, for an <html>. */
export const FONT_VARIABLES = `${manrope.variable} ${readex.variable}`;
