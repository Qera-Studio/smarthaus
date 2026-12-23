import { compile } from "sass";
import { join } from "node:path";

/** The page fade's contract, on the compiled CSS: jsdom applies none of it. */

const css = compile(join(__dirname, "../globals.scss")).css;
const at = css.indexOf(":root[data-page-fade] main > *");
// Its own media query, to the end of the file: nothing follows it.
const block = css.slice(css.lastIndexOf("@media", at));

describe("the page fade", () => {
  test("runs only with motion allowed, and is named nowhere else", () => {
    expect(at).toBeGreaterThan(-1);
    expect(block).toMatch(/^@media \(prefers-reduced-motion: no-preference\)/);
    expect(css.slice(0, css.length - block.length)).not.toMatch(/data-page-fade/);
  });

  test("starts from nothing only for what the router has just put in", () => {
    // Outside @starting-style, opacity 0 would hide a page for good.
    const [own, starting] = block.split("@starting-style");
    expect(starting).toMatch(/opacity:\s*0;/);
    expect(own).not.toMatch(/opacity:\s*0/);
    expect(own).toMatch(/transition-property:\s*opacity;/);
  });

  test("never over the solution opening, which has its own way in", () => {
    expect(block).toMatch(
      /:root\[data-page-fade\]:not\(\[data-solution-opening\]\) main > \* \{\s*opacity:\s*0;/,
    );
  });

  test("is one and a half of the slowest step, 900ms, and even", () => {
    expect(block).toMatch(/transition-duration:\s*calc\(var\(--duration-slower\) \* 1\.5\);/);
    expect(css).toMatch(/--duration-slower:\s*600ms/);
    // The tokens' own curves left the page blank for about 250ms.
    expect(block).toMatch(/cubic-bezier\(0\.61, 1, 0\.88, 1\)/);
  });
});
