import { compile } from "sass";
import { join } from "node:path";

/**
 * From lg a solution page's picture runs up under the bar at rest. The logo
 * takes the light ink (Shivanshu, 2026-11-15); the links keep the dark one and
 * stand on a plate of the light glass (2026-12-13), since Solutions and
 * Packages lie on the picture. e2e/nav-hero-contrast.spec.ts measures what is
 * painted under each link; this pins the rule the measurement relies on.
 */

// One line, single spaces: Sass breaks long values across lines.
const css = compile(join(__dirname, "../Nav.module.scss")).css.replace(/\s+/g, " ");

const plateAt = css.indexOf(
  ":where(:root:has([data-solution-picture])) .nav:not([data-stuck]) .list {",
);
const plate = css.slice(plateAt, css.indexOf("}", plateAt));

describe("the links' plate over a solution's picture", () => {
  it("is drawn from lg only, where the picture reaches the bar", () => {
    expect(plateAt).toBeGreaterThan(-1);
    const lg = css.lastIndexOf("@media (min-width: 1024px)", plateAt);
    expect(lg).toBeGreaterThan(-1);
    // No block closes between the band's opening and the rule.
    const between = css.slice(lg, plateAt);
    expect(between.split("{").length).toBeGreaterThan(between.split("}").length);
  });

  it("is the light glass, a tint and a ring of it 12px wide", () => {
    expect(plate).toMatch(/background-color: var\(--glass-light\);/);
    expect(plate).toMatch(/box-shadow: 0 0 0 12px var\(--glass-light\);/);
  });

  it("changes neither the row's size, which the capsule is measured from, nor the panel's anchor", () => {
    expect(plate).not.toMatch(/padding|margin|border-width|inline-size|width/);
    // A backdrop-filter would make the list the containing block of the
    // Solutions panel, which is placed against the header.
    expect(plate).not.toMatch(/backdrop-filter|position|transform|filter/);
  });

  it("leaves the bar once it shrinks to its glass", () => {
    expect(css).not.toMatch(/\.nav\[data-stuck\] \.list \{[^}]*--glass-light/);
  });
});
