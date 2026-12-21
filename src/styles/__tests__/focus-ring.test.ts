import { compile } from "sass";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The keyboard's ring is one rule in globals.scss, on every element. The
 * modules repeated it link by link until 2026-12-21 and now rely on it, so
 * losing it would leave most of the site with no visible focus (WCAG 2.4.7).
 */

const css = compile(join(process.cwd(), "src/styles/globals.scss")).css;

describe("the global focus ring", () => {
  it("is on every element, in the focus colour, in a layer any component can override", () => {
    const at = css.search(/\n {2}:focus-visible \{/);
    expect(at).toBeGreaterThan(0);
    const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
    expect(body).toMatch(/outline:\s*2px solid var\(--color-border-focus\);/);
    expect(body).toMatch(/outline-offset:\s*2px;/);
    expect(
      css
        .slice(0, at)
        .match(/@layer (\w+) \{/g)
        ?.at(-1),
    ).toBe("@layer base {");
  });

  it("is lifted in that layer for the page itself alone, which a skip link focuses", () => {
    const base = css.slice(css.indexOf("@layer base {"));
    const lifted = [...base.matchAll(/([^{}]+)\{[^{}]*outline(?:-style)?:\s*(?:none|0)\b/g)];
    expect(lifted.map(([, selector]) => selector!.trim())).toEqual(["main:focus"]);
  });

  it.each(["src/app/[lang]/layout.tsx", "src/app/global-not-found.tsx"])(
    "reaches the document %s renders",
    (path) => {
      expect(existsSync(join(process.cwd(), path))).toBe(true);
      expect(readFileSync(join(process.cwd(), path), "utf8")).toMatch(
        /import "[./]*styles\/globals\.scss";/,
      );
    },
  );
});
