import { screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { Pricing } from "../Pricing";
import { CARD_LINES, formatPrice, PricingTiers } from "../../PricingTiers/PricingTiers";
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

      // The homepage had eight site-visit buttons (2026-12-12): the section's
      // one button goes to /packages.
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
   * A starting price is not an offer: the final price follows the site visit.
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

  const phone = scss.indexOf(".tiers[data-prices] {");
  const phoneRules = scss.slice(phone, scss.indexOf(".tierName {", phone));
  /** The row tracks of every grid in `source`, one list for each. */
  const rowTracks = (source: string) =>
    [...source.matchAll(/grid-template-rows: (?:repeat\(2, )?((?:auto )+1fr)/g)].map(([, tracks]) =>
      tracks!.split(" "),
    );

  // One thing for both surfaces: /packages centred its cards until
  // 2026-12-19 (Shivanshu), by a rule of its own.
  it("sets every card's text at the start, with no second arrangement", () => {
    expect(scss).not.toMatch(/text-align|justify-items: center|justify-content: center/);
    expect(scss).not.toMatch(/\.home\b|\.tierCta\b/);
    // The tick's own column, then the line.
    expect(scss).toMatch(/\.includes \{[\s\S]*?grid-template-columns: auto 1fr;/);
  });

  it("gives the cards as many rows as a card has parts", async () => {
    const { container } = await renderServer(<PricingTiers headingLevel="h2" prices />);
    const parts = container.querySelector("[data-tone]")!.children.length;
    expect(scss).toContain(`grid-row: span ${parts};`);
    const row = rowTracks(scss.slice(0, phone));
    expect(row).toHaveLength(2);
    for (const tracks of row) expect(tracks).toHaveLength(parts);
  });

  // Shivanshu, 2026-12-20: all four on one screen to compare, two by two.
  describe("on a phone, on /packages", () => {
    it("stands the cards two by two, without the lists the comparison has", () => {
      expect(phoneRules).toMatch(/@include bp-max\(\$bp-md\)/);
      expect(phoneRules).toMatch(/grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
      expect(phoneRules).toMatch(/\.includesLabel,\s*\.includes,\s*\.more \{\s*display: none;/);
    });

    it("gives a card a row for each part that is left, so the prices stand level", async () => {
      const { container } = await renderServer(<PricingTiers headingLevel="h2" prices />);
      const hidden = ".includesLabel, .includes, .more";
      const card = container.querySelector("[data-tone]")!;
      const left = [...card.children].filter((part) => !part.matches(hidden));
      expect(left).toHaveLength(4);
      expect(phoneRules).toContain(`grid-row: span ${left.length};`);
      expect(phoneRules).toContain("grid-template-rows: subgrid;");
      expect(rowTracks(phoneRules).map((tracks) => tracks.length)).toEqual([left.length]);
      // The price is the last of them, held to the foot of its row.
      expect(left.at(-1)).toHaveClass("price");
      expect(phoneRules).toMatch(/\.price \{\s*align-self: end;/);
    });

    // The homepage has no comparison under its cards, so they keep their lists.
    it("leaves the homepage's cards as they are", async () => {
      const { container: packages } = await renderServer(<PricingTiers headingLevel="h2" prices />);
      expect(packages.querySelector("ul.tiers")).toHaveAttribute("data-prices");
      const { container: home } = await renderServer(<PricingTiers headingLevel="h3" />);
      expect(home.querySelector("ul.tiers")).not.toHaveAttribute("data-prices");
      expect(scss.slice(0, phone)).not.toMatch(/\.more[^{]*\{[^}]*display: none/);
    });
  });

  // At the list's own gap it read as one more line of it (Shivanshu, 2026-12-19).
  it("stands the count of the rest clear of the list", () => {
    expect(scss).toMatch(/\.more \{[^}]*margin-block-start: var\(--tier-more, #\{\$space-4\}\);/);
  });

  /**
   * Shivanshu, 2026-12-21: the homepage's cards taller, its title centred over
   * them, and nothing on /packages changed. So each value the homepage sets has
   * /packages' own behind it, and only the homepage's section sets any.
   */
  describe("the homepage's own cards", () => {
    const home = readFileSync(join(__dirname, "../Pricing.module.scss"), "utf8");
    const step = (source: string, name: string) =>
      Number(source.match(new RegExp(`${name}(?::|,) #\\{\\$space-(\\d+)\\}`))![1]);

    it("reads every value the homepage sets, with /packages' own behind it", () => {
      const set = [...home.matchAll(/(--tier-[\w-]+):/g)].map(([, name]) => name).sort();
      const read = [...scss.matchAll(/var\((--tier-[\w-]+)(, \S)?/g)];
      expect(set.length).toBeGreaterThan(0);
      expect([...new Set(read.map(([, name]) => name))].sort()).toEqual(set);
      expect(read.filter(([, , behind]) => !behind)).toEqual([]);
      expect(scss).not.toMatch(/--tier-[\w-]+:/);
    });

    it("gives every part of a card more room than /packages does", () => {
      for (const name of [
        "--tier-pad",
        "--tier-pad-inline",
        "--tier-gap",
        "--tier-break",
        "--tier-more",
      ])
        expect([name, step(home, name) > step(scss, name)]).toEqual([name, true]);
    });

    it("centres the title and its line, and leaves the cards at the start", () => {
      expect(home).toMatch(/\.intro \{[^.]*text-align: center;/);
      expect(home).toMatch(/\.standfirst \{[^}]*margin-inline: auto;/);
      expect(home.match(/text-align/g)).toHaveLength(1);
    });
  });

  describe("Elevate's card", () => {
    const image = scss.slice(
      scss.indexOf('&[data-tone="image"]'),
      scss.indexOf("// The only dark box"),
    );

    it("stands on the standards section's picture, turned for a tall card", () => {
      expect(image).toMatch(/background-color: var\(--brown-900\);/);
      expect(image).toMatch(/background-size: 100% 100%;/);
      expect(image).toMatch(/color: var\(--color-text-inverse\);/);
      expect(image).toMatch(/forced-colors: active\) \{\s*forced-color-adjust: none;/);
      // The 70% lines lifted, for 4.5:1 over the picture.
      expect(image).toMatch(/\.tierDescription,\s*\.priceLabel \{\s*opacity: 0\.9;/);
      expect(image).toMatch(/\.tierTagline \{\s*opacity: 1;/);
    });

    // Started inside the 1px border, it repeated under it: a line of its foot
    // along the card's head (2026-12-20).
    it("starts from the border's own edge, so no line of it repeats there", () => {
      expect(image).toMatch(/background-size: 100% 100%;[\s\S]*?background-origin: border-box;/);
    });

    // Under the light corner the name read 3.8:1 (2026-12-19).
    it("keeps the light corner away from the words in either language", () => {
      const [, ltr, rtl] = image.match(
        /connectivity\/([\w-]+\.webp)"\);[\s\S]*?\[dir="rtl"\] & \{\s*background-image: url\("\/landing\/connectivity\/([\w-]+\.webp)"\)/,
      )!;
      expect([ltr, rtl]).toEqual(["ground-portrait-right.webp", "ground-portrait.webp"]);
      for (const name of [ltr!, rtl!]) {
        expect(existsSync(join(process.cwd(), "public/landing/connectivity", name))).toBe(true);
      }
    });

    // Shivanshu, 2026-12-19.
    it("moves its gradient only under a mouse, and never under reduced motion", () => {
      const [rest, hover] = image.split(
        "@media (hover: hover) and (prefers-reduced-motion: no-preference)",
      );
      expect(rest).toMatch(/animation-play-state: paused;/);
      expect(rest).not.toMatch(/animation-play-state: running;/);
      expect(hover).toMatch(/&:hover::before,\s*&:hover::after \{[^}]*opacity: 1;/);
      expect(hover).toMatch(/animation-play-state: running;/);
    });

    // At no opacity alone, each sheet was still a layer, and the words over
    // them a layer apart from their picture, which Shivanshu's browser left
    // undrawn (2026-12-21). Visibility holds through the fade both ways.
    it("hides both sheets at rest, so its words are drawn with their picture", () => {
      const [rest, hover] = image.split(
        "@media (hover: hover) and (prefers-reduced-motion: no-preference)",
      );
      expect(rest).toMatch(
        /&::before,\s*&::after \{[^}]*visibility: hidden;\s*opacity: 0;\s*transition-property: opacity, visibility;/,
      );
      expect(rest).not.toMatch(/visibility: visible;/);
      expect(hover).toMatch(
        /&:hover::before,\s*&:hover::after \{\s*visibility: visible;\s*opacity: 1;/,
      );
    });

    it("only darkens with the one sheet, and only lightens to its own cocoa with the other", () => {
      expect(image).toMatch(/&::before \{[^}]*mix-blend-mode: multiply;/);
      expect(image).toMatch(/&::after \{[^}]*mix-blend-mode: lighten;/);
      // Against each other, and not in step.
      expect(image).toMatch(/animation-duration: var\(--tier-dark-turn, 26s\);/);
      expect(image).toMatch(
        /animation-duration: var\(--tier-light-turn, 18s\);\s*animation-direction: reverse;/,
      );
      expect(scss).toMatch(
        /@keyframes tier-turn \{\s*50% \{\s*scale: var\(--tier-swell, 1\);\s*\}\s*to \{\s*rotate: 1turn;/,
      );
    });

    // Shivanshu, 2026-12-21: faster, more aggressive, more dramatic, and on the
    // homepage alone. Contrast is measured in e2e (expectElevateLegible).
    it("turns faster on the homepage, its pools darker and swelling", () => {
      const home = readFileSync(join(__dirname, "../Pricing.module.scss"), "utf8");
      const turns = ["dark", "light"].map((sheet) => [
        Number(home.match(`--tier-${sheet}-turn: (\\d+)s;`)![1]),
        Number(scss.match(`--tier-${sheet}-turn, (\\d+)s`)![1]),
      ]);
      for (const [here, there] of turns) expect(here! * 4).toBeLessThan(there!);
      // expectElevateLegible reads every 13s, 18 times: turns that share few
      // moments, or the readings would fall on the same few again and again.
      const [dark, light] = turns.map(([here]) => here!);
      const read = new Set(
        Array.from({ length: 18 }, (_, i) => `${(i * 13) % dark!} ${(i * 13) % light!}`),
      );
      expect(read.size).toBe(18);
      expect(Number(home.match(/--tier-swell: ([\d.]+);/)![1])).toBeGreaterThan(1);
      expect(home).toMatch(/--tier-dark: var\(--brown-800\);/);
    });

    it("keeps both sheets in the card, behind its words, and out of the pointer's way", () => {
      expect(image).toMatch(/isolation: isolate;\s*overflow: clip;/);
      expect(image).toMatch(/z-index: -1;\s*pointer-events: none;/);
    });
  });
});
