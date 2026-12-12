import { compile } from "sass";
import { join } from "node:path";

/** The figures' layout, on the compiled CSS: jsdom applies none of it. */

const css = compile(join(__dirname, "../Stats.module.scss")).css.replace(/\s+/g, " ");

describe("Stats.module.scss", () => {
  test("sets the figures two by two, 40px down and 24px across", () => {
    expect(css).toMatch(
      /\.grid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*gap: 40px 24px/,
    );
  });

  test("puts the four in one row from lg, 32px across", () => {
    expect(css).toMatch(
      /@media \(min-width: 1024px\) \{ \.grid \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); column-gap: 32px; \} \}/,
    );
  });

  test("draws each figure on a hairline, with no ground of its own (2026-12-12)", () => {
    const card = css.match(/\.card \{([^}]*)\}/)?.[1] ?? "";
    expect(card).toMatch(/border-block-start-width: 1px/);
    expect(card).toMatch(/border-block-start-color: var\(--color-border\)/);
    expect(card).not.toMatch(/background/);
  });

  test("sets the value at the display size", () => {
    expect(css.match(/\.value \{([^}]*)\}/)?.[1]).toMatch(/font-size: var\(--type-display\)/);
  });
});
