import { compile } from "sass";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The two faces (2.1.0): Manrope for the site, Readex Pro for Arabic pages'
 * Arabic. What fails quietly is the order of a stack: a face listed first
 * that also has the other script's letters takes them. next/font's adjusted
 * fallback for Readex Pro is local Arial, with no unicode-range, so it would
 * take every Latin letter on an Arabic page from Manrope.
 */

const css = compile(join(process.cwd(), "src/styles/globals.scss")).css;
// Both documents wear them from one file: the layout and the global 404.
const fonts = readFileSync(join(process.cwd(), "src/lib/fonts.ts"), "utf8");

/** The declarations of the first rule with exactly this selector. */
const rule = (selector: string) => {
  const at = css.search(new RegExp(`(^|[\\s}])${selector.replace(/[()]/g, "\\$&")}\\s*\\{`));
  if (at < 0) return undefined;
  return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
};

describe("the Arabic face", () => {
  it("sets Arabic pages in Readex Pro, then Manrope for their Latin", () => {
    expect(rule("body:lang(ar)")).toMatch(
      /font-family:\s*var\(--font-arabic\),\s*var\(--font-sans\),\s*sans-serif;/,
    );
  });

  it("is only where Arabic is written, so an English page never fetches it", () => {
    // An Arabic page's body, and the Arabic half of the 404 for an address no
    // page answers, which is in both languages. Not every :lang(ar): an
    // English page's toggle says العربية, and would fetch the face for it.
    const users = css.match(/[^{}]*\{[^{}]*var\(--font-arabic\)/g) ?? [];
    expect(users.map((block) => block.slice(0, block.indexOf("{")).trim())).toEqual([
      "body:lang(ar)",
      "[data-not-found=ways]:lang(ar)",
    ]);
  });

  it("loads only its Arabic, unpreloaded, with no Arial fallback ahead of Manrope", () => {
    const readex = fonts.slice(
      fonts.indexOf("Readex_Pro({"),
      fonts.indexOf("});", fonts.indexOf("Readex_Pro({")),
    );
    expect(readex).toContain('variable: "--font-arabic"');
    expect(readex).toContain('subsets: ["arabic"]');
    expect(readex).toContain("preload: false");
    expect(readex).toContain("adjustFontFallback: false");
  });

  it("leaves English pages on Manrope, with its own adjusted fallback", () => {
    // body has more than one rule; the one that sets its face.
    expect(css).toMatch(/(^|[\s}])body\s*\{[^}]*font-family:\s*var\(--font-sans/);
    const manrope = fonts.slice(
      fonts.indexOf("Manrope({"),
      fonts.indexOf("});", fonts.indexOf("Manrope({")),
    );
    expect(manrope).not.toContain("adjustFontFallback");
  });
});
