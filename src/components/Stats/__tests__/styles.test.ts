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

  test("from lg spreads the four along one row, the first and last on the edges", () => {
    expect(css).toMatch(
      /@media \(min-width: 1024px\) \{ \.grid \{ display: flex; justify-content: space-between; gap: 32px; \} \}/,
    );
  });

  test("draws each figure with no rule and no ground of its own (2026-12-12)", () => {
    const card = css.match(/\.card \{([^}]*)\}/)?.[1] ?? "";
    expect(card).not.toMatch(/border|background|padding/);
  });

  test("sets the title and its line side by side from lg, stacked below it", () => {
    expect(css).toMatch(/\.intro \{ display: grid; gap: 24px; \}/);
    expect(css).toMatch(
      /@media \(min-width: 1024px\) \{ \.intro \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: 32px; \} \}/,
    );
  });

  const gate =
    "@media \\(prefers-reduced-motion: no-preference\\) and \\(forced-colors: none\\) \\{ @supports \\(animation-timeline: view\\(\\)\\) and \\(width: calc\\(sibling-index\\(\\) \\* 1px\\)\\) \\{";

  test("holds each character at 30% until the fill reaches it, in reading order", () => {
    expect(css).toMatch(
      /@property --stats-fill \{ syntax: "<number>"; inherits: true; initial-value: 1; \}/,
    );
    const rule = css.match(new RegExp(`${gate} .*?\\.char \\{([^}]*)\\}`))?.[1];
    expect(rule).toMatch(
      /opacity: clamp\(0\.3, 0\.3 \+ 0\.7 \* \(var\(--stats-fill\) \* sibling-count\(\) - sibling-index\(\) \+ 1\), 1\);/,
    );
  });

  // 24px at every width, large text, the size the faint state's 3:1 depends
  // on (Shivanshu, 2026-12-14).
  // One step more than before (Shivanshu, 2026-12-14): 80px, and 128px from lg.
  test("leaves 80px between the title's row and the figures, 128px from lg", () => {
    expect(css).toMatch(/\.stats \{ display: grid; gap: 80px;/);
    expect(css).toMatch(/@media \(min-width: 1024px\) \{ \.stats \{ gap: 128px;/);
  });

  test("sets the line at 24px at every width, on 32px lines", () => {
    expect(css.match(/\.statement \{([^}]*)\}/)?.[1]).toMatch(/font-size: 1\.5rem;/);
    expect(css.match(/\.statement \{([^}]*)\}/)?.[1]).toMatch(/line-height: 32px;/);
  });

  test("leaves the line whole outside the fill's conditions", () => {
    const outside = css.replace(new RegExp(`${gate} .*?\\} \\} \\}`), "");
    expect(outside).not.toMatch(/\.char \{/);
  });

  test("fills the line on the scroll only where motion is welcome and the colours are the page's", () => {
    const rule = css.match(new RegExp(`${gate} \\.statement \\{([^}]*)\\}`))?.[1];
    expect(rule).toMatch(/animation-name: stats-fill;/);
    // Zero inset: the default is html's scroll-padding, the nav and the consent.
    expect(rule).toMatch(/animation-timeline: view\(block 0px\);/);
    expect(rule).toMatch(/animation-range: cover 10% cover 50%;/);
    expect(css).toMatch(
      /@keyframes stats-fill \{ from \{ --stats-fill: 0; \} to \{ --stats-fill: 1; \} \}/,
    );
  });

  test("sets the value at the display size", () => {
    expect(css.match(/\.value \{([^}]*)\}/)?.[1]).toMatch(/font-size: var\(--type-display\)/);
  });
});
