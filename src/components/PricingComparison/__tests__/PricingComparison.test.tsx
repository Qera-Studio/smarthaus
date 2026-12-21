import { compile } from "sass";
import { join } from "node:path";
import { screen } from "@testing-library/react";

import { PricingComparison } from "../PricingComparison";
import { PRICING_PAGE } from "../../../../sanity/seed/pricing-page";
import { renderServer } from "../../../__tests__/helpers/server";
import { getDoc } from "../../../sanity/fetch";

const { lang } = jest.requireMock<{ lang: jest.Mock }>("next/root-params");
const COMPARISON = PRICING_PAGE.comparison;
const PRICING_TIERS = PRICING_PAGE.tiers;

/**
 * What the markup promises that the stylesheet cannot: every section starts
 * open, every description starts closed, and each cell names its column for a
 * screen reader because there is no <table> to do it.
 *
 * Appearance is not asserted; jsdom applies no CSS Modules.
 */
describe("PricingComparison", () => {
  it("opens every section and closes every description by default", async () => {
    const { container } = await renderServer(<PricingComparison />);

    const sections = container.querySelectorAll("details:not(details details)");
    expect(sections).toHaveLength(COMPARISON.length);
    for (const s of sections) expect(s).toHaveAttribute("open");

    const rows = container.querySelectorAll("details details");
    expect(rows).toHaveLength(COMPARISON.reduce((n, s) => n + s.rows.length, 0));
    for (const r of rows) expect(r).not.toHaveAttribute("open");
  });

  it("renders every section title and every feature with its description", async () => {
    await renderServer(<PricingComparison />);
    for (const section of COMPARISON) {
      expect(screen.getByRole("heading", { level: 3, name: section.title })).toBeInTheDocument();
      for (const row of section.rows) {
        expect(screen.getByText(row.feature)).toBeInTheDocument();
        expect(screen.getByText(row.description)).toBeInTheDocument();
      }
    }
  });

  /**
   * The load-bearing one. With no <table>, the only thing that tells a screen
   * reader which package a count or a tick belongs to is the hidden label in
   * the cell.
   */
  it("names the package in every cell so a count or a mark reads as a sentence", async () => {
    const { container } = await renderServer(<PricingComparison />);
    const text = container.textContent ?? "";
    for (const tier of PRICING_TIERS) {
      expect(text).toContain(`${tier.name}: Included`);
    }
    expect(text).toContain("Starter: Not included");
    // The deck's counts: lighting keypads, then CCTV cameras, by package.
    expect(text).toContain("Starter: 3Aura: 6Elevate: 13Luxe: 20");
    expect(text).toContain("Starter: 1Aura: 1Elevate: 1Luxe: 4");
  });

  it("says included and not included in Arabic on an Arabic page", async () => {
    lang.mockResolvedValue("ar");
    try {
      const { container } = await renderServer(<PricingComparison />);
      const text = container.textContent ?? "";
      expect(text).toContain(": مشمول");
      expect(text).toContain(": غير مشمول");
      expect(text).not.toMatch(/Included|Not included/);
    } finally {
      lang.mockResolvedValue("en");
    }
  });

  it("gives every cell of a row one package, in the cards' order", async () => {
    const { container } = await renderServer(<PricingComparison />);
    const cells = [...container.querySelectorAll(".visually-hidden")].map((el) => el.textContent);
    const rows = COMPARISON.flatMap((section) => section.rows);
    expect(cells).toHaveLength(rows.length * PRICING_TIERS.length);
    cells.forEach((cell, i) => {
      expect(cell).toMatch(new RegExp(`^${PRICING_TIERS[i % PRICING_TIERS.length]!.name}: `));
    });
  });

  it("draws the not-included mark without a dash character", async () => {
    const { container } = await renderServer(<PricingComparison />);
    const text = container.textContent ?? "";
    // Em and en dash. Hyphens are legitimate in feature names (Multi-room).
    expect(text).not.toMatch(/[—–]/);
  });

  it("titles the comparison with an h2", async () => {
    await renderServer(<PricingComparison />);
    expect(
      screen.getByRole("heading", { level: 2, name: "What each package includes" }),
    ).toBeInTheDocument();
  });

  // It scrolled sideways on a phone until 2026-12-20, behind a Tab stop of its
  // own. Now the only stops are the sections and the rows.
  it("has no scroll region, so nothing to focus but its summaries", async () => {
    const { container } = await renderServer(<PricingComparison />);
    expect(container.querySelector("[tabindex]")).toBeNull();
    expect(container.querySelector('[role="group"]')).toBeNull();
  });

  it("names every package in the head, which a screen reader never reads twice", async () => {
    const { container } = await renderServer(<PricingComparison />);
    const head = container.querySelector(".head")!;
    expect(head).toHaveAttribute("aria-hidden", "true");
    expect([...head.children].slice(1).map((cell) => cell.textContent)).toEqual(
      PRICING_TIERS.map((tier) => tier.name),
    );
  });

  it("emits no structured data for the packages", async () => {
    const { container } = await renderServer(<PricingComparison />);
    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
  });

  // The Studio refuses to publish a row with a cell more than the packages,
  // but a draft holds one, and the preview renders drafts. A key clash would
  // fail the test on jest.setup.ts's console guard.
  it("draws every cell of a draft row longer than the packages, without a key clash", async () => {
    const seed = jest.requireActual("../../../../sanity/seed") as {
      seedDoc: (id: string) => typeof PRICING_PAGE;
    };
    const [section, ...sections] = COMPARISON;
    const [row, ...rows] = section!.rows;
    const long = { ...row!, values: [...row!.values, { included: true }] };
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "pricingPage"
          ? { ...PRICING_PAGE, comparison: [{ ...section!, rows: [long, ...rows] }, ...sections] }
          : seed.seedDoc(id),
      );
    try {
      const { container } = await renderServer(<PricingComparison />);
      const first = container.querySelector(`.row`)!;
      expect(first.querySelectorAll(".cell")).toHaveLength(PRICING_TIERS.length + 1);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });
});

/**
 * All four packages on every screen (Shivanshu, 2026-12-20). e2e measures what
 * is drawn; this pins the rules it relies on.
 */
describe("the comparison's stylesheet", () => {
  const css = compile(join(__dirname, "../PricingComparison.module.scss")).css.replace(/\s+/g, " ");

  /** The declarations of the first rule for exactly this selector, from `at`. */
  function rule(selector: string, at = 0) {
    const start = css.indexOf(` ${selector} {`, at);
    if (start < 0) throw new Error(`no rule for ${selector}`);
    return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  }

  it("never scrolls sideways", () => {
    expect(css).not.toMatch(/overflow(-x|-inline)?: (auto|scroll)/);
    expect(css).not.toMatch(/min-inline-size: (?!0)/);
  });

  it("gives a package 44px on a phone and the device's name the rest", () => {
    expect(rule(".comparison")).toMatch(/--compare-col-tier: 2\.75rem;/);
    expect(rule(".head, .row")).toMatch(
      /grid-template-columns: minmax\(0, 1fr\) repeat\(4, var\(--compare-col-tier\)\);/,
    );
  });

  it("shares the room out from md", () => {
    const wide = css.indexOf("@media (min-width: 768px) { .head, .row {");
    expect(wide).toBeGreaterThan(-1);
    expect(rule(".head, .row", wide)).toMatch(
      /grid-template-columns: minmax\(12\.5rem, 2fr\) repeat\(4, minmax\(7rem, 1fr\)\);/,
    );
  });

  it("holds the head to the top of the screen at every width, on a screen with the height for it", () => {
    expect(rule(".head")).not.toMatch(/position|inset/);
    const tall = css.indexOf("@media (min-height: 32rem) { .head {");
    expect(tall).toBeGreaterThan(-1);
    expect(rule(".head", tall)).toMatch(/position: sticky;/);
    expect(rule(".head", tall)).toMatch(/inset-block-start: 0;/);
  });

  // Shift+Tab stops a control at the head of the screen, under the head row,
  // which hid it whole (WCAG 2.4.11, checklist 189).
  it("has a control stop clear of the head, by more than the head's height", () => {
    expect(rule(".comparison")).toMatch(/--compare-head-block: 3rem;/);
    expect(rule(".sectionSummary, .featureSummary")).toMatch(
      /scroll-margin-block-start: var\(--compare-head-block\);/,
    );
  });

  // The head's box reaches up by the nav's clearance and paints: short of it,
  // it cut the feet off the heading's p and g (2026-12-20).
  it("leaves the heading's descenders clear of the head's box", () => {
    expect(rule(".heading")).toMatch(
      /margin-block-end: max\(32px, var\(--compare-nav-clearance\) \+ 0\.25em\);/,
    );
  });

  it("runs an open description across the whole row on a phone, not down the name's column", () => {
    const phone = css.indexOf("@media (max-width: 767px) { .description {");
    expect(phone).toBeGreaterThan(-1);
    expect(rule(".description", phone)).toMatch(/inline-size: 100cqi;/);
    // What the width is measured against: the table, the row's own width.
    expect(rule(".table")).toMatch(/container-type: inline-size;/);
    // And what lets it past the column: nothing clips it sideways.
    const contents = css.match(/\.(section|feature)::details-content \{[^}]*/g)!;
    const clipping = contents.filter((block) => block.includes("overflow"));
    expect(clipping).toHaveLength(2);
    for (const block of clipping) expect(block).toMatch(/overflow-x: visible; overflow-y: clip;/);
  });

  it("hyphenates only on the narrowest phones, and only a long word", () => {
    const narrow = css.indexOf("@container (max-width: 19rem)");
    expect(narrow).toBeGreaterThan(-1);
    const name = rule(".featureName", narrow);
    expect(name).toMatch(/hyphens: auto;/);
    expect(name).toMatch(/hyphenate-limit-chars: 10 4 4;/);
    // Safari's own two, which it reads in place of the standard one.
    expect(name).toMatch(/-webkit-hyphenate-limit-before: 4;/);
    expect(name).toMatch(/-webkit-hyphenate-limit-after: 4;/);
    expect(css.match(/hyphens: auto/g)).toHaveLength(1);
  });

  it("keeps a count level with the first line of its device's name", () => {
    expect(rule(".head, .row")).toMatch(/align-items: start;/);
    expect(rule(".cell")).toMatch(/min-block-size: calc\(var\(--type-body\) \* [\d.]+\);/);
  });
});
