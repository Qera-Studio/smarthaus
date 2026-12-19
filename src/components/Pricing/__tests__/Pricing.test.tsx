import { screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { Pricing } from "../Pricing";
import { CARD_LINES, formatPrice } from "../../PricingTiers/PricingTiers";
import { PRICING_PAGE } from "../../../../sanity/seed/pricing-page";
import { renderServer } from "../../../__tests__/helpers/server";

/**
 * Every package, device count and price here is the package deck's (Shivanshu,
 * 2026-11-19). What is asserted is that the cards print the deck as it is,
 * and that the section stays a reading surface rather than quietly becoming a
 * machine-readable one.
 *
 * Appearance is not asserted — jsdom applies no CSS Modules, so a test that
 * checked the card grounds would pass against an empty stylesheet. The tone
 * attribute IS asserted, because it is the hook the stylesheet keys on and a
 * typo there fails silently in a way no visual test at this level would catch.
 */
describe("Pricing", () => {
  it("renders the deck's four packages, each with its line and its home", async () => {
    await renderServer(<Pricing />);

    const cards = screen.getAllByRole("listitem").filter((li) => li.dataset.tone);
    expect(cards).toHaveLength(4);

    const names = cards.map((c) => within(c).getByRole("heading", { level: 3 }).textContent);
    expect(names).toEqual(["Starter", "Aura", "Elevate", "Luxe"]);
    // Distinct, so a copy-paste in the data is caught rather than shipped.
    expect(new Set(names).size).toBe(4);

    cards.forEach((card, i) => {
      const tier = PRICING_PAGE.tiers[i]!;
      expect(within(card).getByText(tier.tagline)).toBeInTheDocument();
      expect(within(card).getByText(tier.description)).toBeInTheDocument();
    });
  });

  /**
   * The amount shows only on /packages' cards (Shivanshu, 2026-12-19,
   * checklist 147), where src/app/__tests__/pricing-page.test.tsx pins it;
   * the section's button goes there.
   */
  it("prints no price on the homepage's cards", async () => {
    const { container } = await renderServer(<Pricing />);
    expect(screen.queryByText("Starting from")).toBeNull();
    expect(container.textContent).not.toMatch(/AED|\d{2},\d{3}/);
  });

  it("formats a price as whole dirhams with grouping, never with fils", () => {
    expect(formatPrice(16000)).toMatch(/^AED\s16,000$/);
    expect(formatPrice(68000.4)).toMatch(/^AED\s68,000$/);
  });

  it("gives every tier a non-empty feature list, and no button of its own", async () => {
    await renderServer(<Pricing />);

    const cards = screen.getAllByRole("listitem").filter((li) => li.dataset.tone);

    for (const card of cards) {
      const features = within(card).getAllByRole("listitem");
      expect(features.length).toBeGreaterThan(0);
      expect(features.every((f) => (f.textContent ?? "").trim().length > 0)).toBe(true);

      // The homepage had eight site-visit buttons (2026-12-12). /packages
      // keeps each card's; here the section's one button goes there.
      expect(within(card).queryByRole("link")).toBeNull();
    }
    expect(screen.getByRole("link", { name: "Compare the packages" })).toHaveAttribute(
      "href",
      "/packages",
    );
  });

  // Shivanshu, 2026-12-12: a summary and the top five or six, the rest left
  // to the table. Luxe listed 17, and every card on its row grew to match.
  it("shows each card's first six lines and counts the rest", async () => {
    await renderServer(<Pricing />);
    const cards = screen.getAllByRole("listitem").filter((li) => li.dataset.tone);
    cards.forEach((card, i) => {
      const { includes } = PRICING_PAGE.tiers[i]!;
      const lines = within(card)
        .getAllByRole("listitem")
        .map((li) => li.textContent);
      expect(lines).toEqual(includes.slice(0, CARD_LINES));
      expect(
        within(card).getByText(`and ${includes.length - CARD_LINES} more in the comparison`),
      ).toBeInTheDocument();
    });
  });

  it("sends the comparison button to /packages, the page's address since 2026-12-12", async () => {
    await renderServer(<Pricing />);
    expect(screen.getByRole("link", { name: "Compare the packages" })).toHaveAttribute(
      "href",
      "/packages",
    );
  });

  /**
   * The load-bearing one.
   *
   * A starting price is not an offer: the final price follows the site survey.
   * Printing it for a human reader is a product decision; feeding it to an
   * answer engine as an Offer it would quote as the price is not. Adding Offer
   * or Product markup means deliberately deleting this test, which is the
   * point of it.
   */
  it("emits no structured data for the starting prices", async () => {
    const { container } = await renderServer(<Pricing />);
    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
  });

  it("marks each card with the tone its stylesheet keys on", async () => {
    await renderServer(<Pricing />);

    const tones = screen
      .getAllByRole("listitem")
      .filter((li) => li.dataset.tone)
      .map((li) => li.dataset.tone);

    expect(tones).toEqual(["sand", "sand", "image", "dark"]);
  });

  /**
   * data-ground marks a dark-painted box so globals.scss can invert the cursor
   * and ScrollToTop can pick its own colour. It inherits, so claiming it on the
   * section would say the light canvas and the two sand cards are dark ground.
   *
   * The section sits on the page's own light ground: only the Luxe card
   * paints dark.
   */
  it("claims dark ground only on the two cards that paint dark", async () => {
    const { container } = await renderServer(<Pricing />);

    expect(container.querySelector("section")).not.toHaveAttribute("data-ground");

    // Luxe's brown-950, and Elevate's standards ground (Shivanshu, 2026-12-15).
    const dark = container.querySelectorAll('[data-ground="dark"]');
    expect(Array.from(dark, (card) => card.getAttribute("data-tone"))).toEqual(["image", "dark"]);
  });

  it("renders no raw braces to the reader", async () => {
    const { container } = await renderServer(<Pricing />);
    expect(container.textContent).not.toMatch(/[{}]/);
  });

  it("uses no em dashes in the copy", async () => {
    const { container } = await renderServer(<Pricing />);
    expect(container.textContent).not.toMatch(/—/);
  });
});

describe("the cards' stylesheet", () => {
  const scss = readFileSync(join(__dirname, "../../PricingTiers/PricingTiers.module.scss"), "utf8");

  it("centres every card's text on /packages, the one exception to the start (Shivanshu, 2026-12-15)", () => {
    expect(scss).toMatch(/\.tier \{\s*position: relative;\s*text-align: center;/);
    expect(scss).toMatch(/\.price \{[^}]*justify-items: center;/);
    // The tick stays beside its line, the pair centred.
    expect(scss).toMatch(/grid-template-columns: auto auto;\s*justify-content: center;/);
  });

  it("sets the homepage's cards at the start (Shivanshu, 2026-12-19)", () => {
    const home = scss.slice(scss.indexOf("  .home {"));
    expect(home).toMatch(/\.tier \{\s*text-align: start;/);
    expect(home).toMatch(/\.includes li \{\s*justify-content: start;/);
  });

  it("marks the homepage's list, and only it, for those rules", async () => {
    await renderServer(<Pricing />);
    const list = screen.getAllByRole("list").find((ul) => ul.querySelector("[data-tone]"))!;
    expect(list.className).toMatch(/\bhome\b/);
  });

  it("grounds Elevate in the standards section's picture, turned for a tall card", () => {
    const image = scss.slice(scss.indexOf('&[data-tone="image"]'));
    expect(image).toMatch(/background-color: var\(--brown-900\);/);
    expect(image).toMatch(
      /background-image: url\("\/landing\/connectivity\/ground-portrait\.webp"\);\s*background-size: 100% 100%;/,
    );
    expect(image).toMatch(/color: var\(--color-text-inverse\);/);
    expect(image).toMatch(/forced-colors: active\) \{\s*forced-color-adjust: none;/);
    // The 70% lines lifted, for 4.5:1 over the light corner.
    expect(image).toMatch(/\.tierDescription,\s*\.priceLabel \{\s*opacity: 0\.9;/);
    expect(image).toMatch(/\.tierTagline \{\s*opacity: 1;/);
    expect(
      existsSync(join(process.cwd(), "public/landing/connectivity/ground-portrait.webp")),
    ).toBe(true);
  });
});
