import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectElevateLegible,
  expectNoHorizontalOverflow,
  expectWordsDrawn,
  withConsentDecided,
} from "./checks";

/**
 * The four packages on the homepage, from the package deck (2026-11-19).
 *
 * Two things here cannot be caught by the unit suite, and both are the reason
 * this file exists: contrast on the Elevate card, whose ground is an image
 * rather than a token and so cannot be reasoned about from the stylesheet; and
 * the full-bleed ground, which depends on body's cap and the viewport width and
 * therefore only exists in a real browser.
 *
 * Keyed on [data-pricing]: the module's class names are hashed at build time.
 */

const pricing = (page: import("@playwright/test").Page) => page.locator("[data-pricing]");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("keeps the homepage to one h1 and titles the section with an h2", async ({ page }) => {
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    pricing(page).getByRole("heading", { level: 2, name: "Designed around your home" }),
  ).toBeVisible();
});

// The homepage had eight site-visit buttons (2026-12-12): no card has one, and
// the section's one button goes to /packages.
test("shows four packages with no button of their own, and one to /packages", async ({ page }) => {
  const section = pricing(page);
  await expect(section.locator("[data-tone]")).toHaveCount(4);
  await expect(section.locator("[data-tone]").getByRole("link")).toHaveCount(0);
  await expect(section.getByRole("link")).toHaveCount(1);
  await expect(section.getByRole("link", { name: "Compare the packages" })).toHaveAttribute(
    "href",
    "/packages",
  );
});

/**
 * The amount shows only on /packages' cards (Shivanshu, 2026-12-19, checklist
 * 147; shown here from 2026-11-19), where e2e/pricing-page.spec.ts reads it.
 */
test("prints no price on the cards: the amounts are on /packages", async ({ page }) => {
  await expect(pricing(page).getByText("Starting from", { exact: true })).toHaveCount(0);
  expect(await pricing(page).textContent()).not.toMatch(/AED|\d{2},\d{3}/);
});

// Shivanshu, 2026-12-21; the title was at the start from 2026-12-12. Read on
// the letters, since a box as wide as the column is always in its middle.
for (const path of ["/", "/ar"]) {
  test(`centres the title and the line under it over the cards: ${path}`, async ({ page }) => {
    await page.goto(path);
    const off = await pricing(page).evaluate((section) => {
      const cards = section.querySelector("ul")!.getBoundingClientRect();
      return ["h2", "h2 + p"].flatMap((part) => {
        const range = document.createRange();
        range.selectNodeContents(section.querySelector(part)!);
        const rows = new Map<number, { left: number; right: number }>();
        for (const { left, right, bottom } of range.getClientRects()) {
          const row = Math.round(bottom / 8);
          const has = rows.get(row) ?? { left, right };
          rows.set(row, { left: Math.min(has.left, left), right: Math.max(has.right, right) });
        }
        return [...rows.values()].map(
          ({ left, right }) => (left + right) / 2 - (cards.left + cards.right) / 2,
        );
      });
    });
    expect(off.length).toBeGreaterThanOrEqual(2);
    // A space at a line's end hangs past its letters.
    for (const by of off) expect(Math.abs(by)).toBeLessThan(4);
  });
}

// The cards' own text stays at the start under it (Shivanshu, 2026-12-19,
// checklist 146, and again 2026-12-21).
test("sets every card's text at the start, its ticks beside their lines", async ({ page }) => {
  const cards = pricing(page).locator("[data-tone]");
  await expect(cards).toHaveCount(4);
  for (const card of await cards.all()) {
    await expect(card).toHaveCSS("text-align", /^(start|left)$/);
    const [name, line] = await Promise.all([
      card.getByRole("heading").boundingBox(),
      card.locator("ul li").first().boundingBox(),
    ]);
    const box = (await card.boundingBox())!;
    // The name and the first line both begin at the card's padding, not its middle.
    expect(name!.x - box.x).toBeLessThan(30);
    expect(line!.x - box.x).toBeLessThan(30);
  }
});

/**
 * The section shipped with a full-bleed dark ground first, which put two dark
 * blocks back to back under the Process rail. It paints nothing of its own now
 * and sits on the page canvas, so a background reappearing here is a
 * regression rather than a style choice.
 */
test("paints no ground of its own", async ({ page }) => {
  const bg = await pricing(page).evaluate((el) => getComputedStyle(el).backgroundColor);
  // Transparent, in whichever spelling the engine reports.
  expect(["rgba(0, 0, 0, 0)", "transparent"]).toContain(bg);
});

/**
 * Four across in one row is the point of the layout: the tiers are meant to be
 * compared at a glance, not scrolled through. Below lg they wrap, which is
 * intended, so this is asserted at a desktop width only.
 */
test("puts all four tiers on one row at desktop width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await pricing(page).scrollIntoViewIfNeeded();

  const tops = await pricing(page)
    .locator("[data-tone]")
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));

  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
});

// The Elevate card's ground is the standards section's picture, turned for a
// tall card (Shivanshu, 2026-12-15). It was plain linen from 2026-12-13, when
// its blurred swirl went for reading as a stray light patch, file and all.
test("draws the Elevate card on the standards section's ground, its words in the light ink", async ({
  page,
}) => {
  const card = pricing(page).locator('[data-tone="image"]');
  const [image, size, ground, ink] = await card.evaluate((el) => [
    getComputedStyle(el).backgroundImage,
    getComputedStyle(el).backgroundSize,
    getComputedStyle(el).backgroundColor,
    getComputedStyle(el).color,
  ]);
  // Its light corner is away from the words, which start at the left.
  expect(image).toContain("/landing/connectivity/ground-portrait-right.webp");
  expect(size).toBe("100% 100%");
  // brown-900 under it, darker than the picture anywhere, if it never loads.
  expect(ground).toBe("rgb(20, 17, 14)");
  expect(ink).toBe("rgb(240, 233, 221)");
  for (const file of ["ground-portrait-right.webp", "ground-portrait.webp"]) {
    expect((await page.request.get(`/landing/connectivity/${file}`)).status()).toBe(200);
  }
  expect((await page.request.get("/hero/pricing/connectedPricingBg.webp")).status()).toBe(404);
});

// In Arabic the words start at the right, so the light corner is at the left.
test("turns the Elevate card's ground round on the Arabic page", async ({ page }) => {
  await page.goto("/ar");
  await expect(pricing(page).locator('[data-tone="image"]')).toHaveCSS(
    "background-image",
    /\/ground-portrait\.webp"\)$/,
  );
});

// The name read 3.8:1 here from the day the homepage's cards came to the
// start until the picture was turned (2026-12-19).
for (const path of ["/", "/ar"]) {
  test(`holds the Elevate card's words to their contrast on its picture: ${path}`, async ({
    page,
    isMobile,
  }) => {
    // The banner's scroll padding left an iPhone 17 294px for the 365px card,
    // which landed 20px above the screen and could not be read (2026-12-21).
    await withConsentDecided(page);
    // The narrow width first: from its cache Chromium would keep the wide one's
    // larger pictures, and warn that this one's preloads went unused. A phone
    // keeps its own width and is made taller: the card is 493px since
    // 2026-12-21, more than its screen has clear of the nav, and it is read whole.
    for (const width of isMobile ? [page.viewportSize()!.width] : [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectElevateLegible(page, !isMobile);
    }
  });
}

// Arriving as a visitor does, by scroll, with the cards still fading in: that
// is how Elevate's stood bare in Shivanshu's browser (2026-12-21).
test.describe("the four cards, scrolled to", () => {
  test.use({ reveal: true });
  for (const path of ["/", "/ar"]) {
    test(`have every word drawn once they are in: ${path}`, async ({ page, isMobile }) => {
      await withConsentDecided(page);
      const width = isMobile ? page.viewportSize()!.width : 1900;
      await page.setViewportSize({ width, height: 950 });
      await page.goto(path);
      const cards = pricing(page).locator("[data-tone]");
      await expect(cards.first()).toHaveAttribute("data-reveal", "waiting");
      for (const card of await cards.all()) {
        await card.scrollIntoViewIfNeeded();
        await expect(card).toHaveAttribute("data-reveal", "");
        await expectWordsDrawn(page, card);
      }
    });
  }
});

/**
 * No horizontal scrollbar. Four columns at a fixed minimum would be the usual
 * way to cause one, so this guards the `minmax(0, 1fr)` tracks: without the 0
 * a grid column refuses to shrink below its content and the row pushes the
 * page sideways at narrow widths.
 */
test("does not introduce a horizontal scrollbar", async ({ page }) => {
  await expectNoHorizontalOverflow(page);
});

/**
 * The gate that matters: 4.5:1 body contrast is an Accessibility System
 * [Floor], on each of the four cards' grounds. axe reads the composited
 * pixels, which reading the stylesheet cannot.
 */
test("passes axe with no violations", async ({ page }) => {
  await pricing(page).scrollIntoViewIfNeeded();

  await expectAccessible(page, { include: "[data-pricing]" });
});
