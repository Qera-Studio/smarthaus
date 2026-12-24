import { compile } from "sass";
import { join } from "node:path";

// The legal pages' tables on a phone, which jsdom does not lay out;
// e2e/legal.spec.ts measures where their columns fall.

const css = compile(join(__dirname, "../LegalPage.module.scss")).css;
const phone = [...css.matchAll(/@media \(max-width: 767px\) \{([\s\S]*?)\n {2}\}/g)]
  .map((match) => match[1])
  .join("\n");

function rule(selector: string, sheet = phone) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = sheet.match(new RegExp(`(?:^|[};\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!found) throw new Error(`no rule for ${selector}`);
  return found[1]!;
}

// Shivanshu, 2026-12-23: nobody saw that the privacy table had more columns.
describe("a table that scrolls on a phone", () => {
  test("shows a shadow on a side with more past it, covered once that end is reached", () => {
    const wrap = rule(".tableWrap");
    expect(wrap).toMatch(/background-attachment:\s*local, local, scroll, scroll/);
    expect(
      wrap.match(
        /linear-gradient\(calc\(-?90deg \* var\(--inline-sign\)\), var\(--color-bg-canvas\)/g,
      ),
    ).toHaveLength(2);
    expect(wrap.match(/radial-gradient/g)).toHaveLength(2);
    // Each at the start or the end side, turned by the inline sign in Arabic.
    expect(wrap).toMatch(/--legal-start:\s*calc\(50% - 50% \* var\(--inline-sign\)\)/);
    expect(wrap).toMatch(/--legal-end:\s*calc\(50% \+ 50% \* var\(--inline-sign\)\)/);
    expect(wrap).toMatch(/background-position:\s*var\(--legal-start\) 50%, var\(--legal-end\) 50%/);
    expect(wrap).toMatch(/background-repeat:\s*no-repeat/);
  });

  test("keeps the covers wider than the shadows, so a reached end shows none", () => {
    const [cover, , shade] = rule(".tableWrap")
      .match(/background-size:\s*([^;]+)/)![1]!
      .split(",")
      .map((size) => parseFloat(size));
    expect(cover).toBeGreaterThan(shade!);
  });

  test("gives each column after the labels most of the screen, and holds it", () => {
    const table = rule(".table:has(thead)");
    expect(table).toMatch(/--legal-column:\s*70vw/);
    expect(table).toMatch(
      /inline-size:\s*calc\(var\(--legal-label\) \+ 2 \* var\(--legal-column\)\)/,
    );
    expect(table).toMatch(/table-layout:\s*fixed/);
    expect(table).toMatch(/min-inline-size:\s*0/);
    expect(rule(".table:has(thead):has(thead th:nth-child(4))")).toMatch(
      /calc\(var\(--legal-label\) \+ 3 \* var\(--legal-column\)\)/,
    );
    expect(rule(".table:has(thead) thead th:first-child")).toMatch(
      /inline-size:\s*var\(--legal-label\)/,
    );
  });

  test("leaves a wider screen as it was: no shadow, and the columns as wide as the text", () => {
    const wide = css.replace(/@media \(max-width: 767px\) \{[\s\S]*?\n {2}\}/g, "");
    expect(wide).not.toMatch(/radial-gradient|--legal-column/);
    expect(rule(".table:has(thead)", wide)).toMatch(/min-inline-size:\s*36rem/);
  });
});
