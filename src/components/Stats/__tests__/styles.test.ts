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

  // Shivanshu, 2026-12-21: no rule across the top, no title to stand beside.
  test("draws no rule over the section, and lays the line and the figures in one column", () => {
    const section = css.match(/\.stats \{([^}]*)\}/)?.[1];
    expect(section).toMatch(/display: grid;/);
    expect(section).not.toMatch(/border|grid-template/);
    // Its 96px above is padding now: a margin is what sits outside a rule.
    expect(section).toMatch(/padding-block: 96px;/);
    expect(section).not.toMatch(/margin/);
    expect(css).not.toMatch(/\.intro|\.heading/);
  });

  test("holds the hidden title inside the section, which it is pinned to", () => {
    expect(css.match(/\.stats \{([^}]*)\}/)?.[1]).toMatch(/position: relative;/);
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

  // One step more than before (Shivanshu, 2026-12-14): 80px, and 128px from lg.
  test("leaves 80px between the line and the figures, 128px from lg", () => {
    expect(css).toMatch(/\.stats \{[^}]*gap: 80px;/);
    expect(css).toMatch(/@media \(min-width: 1024px\) \{ \.stats \{ gap: 128px;/);
  });

  // 8px up on the 24px it had, type and lines both, and about 100 characters
  // to a line at 1440 (Shivanshu, 2026-12-21).
  test("sets the line at 32px at every width, on 40px lines", () => {
    const line = css.match(/\.statement \{([^}]*)\}/)?.[1];
    expect(line).toMatch(/font-size: 2rem;/);
    expect(line).toMatch(/line-height: 40px;/);
    // One rule sets it: no width gets a size of its own.
    expect(css.match(/\.statement \{[^}]*font-size/g)).toHaveLength(1);
  });

  test("lets the line fill the column at 1440, 1392px, and no more on a wider screen", () => {
    expect(css.match(/\.statement \{([^}]*)\}/)?.[1]).toMatch(/max-inline-size: 1392px;/);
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
