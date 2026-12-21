import { test, expect, type Page } from "./fixtures";

/**
 * Every homepage section after the hero sits 96px clear of its neighbours,
 * above and below, at every width (2026-10-04, at Shivanshu's call: the
 * process stack was touching the carousel).
 *
 * A section whose top is a rule has its 96px above as a margin outside the
 * rule, and its padding above is the gap under the rule.
 */

// Two framed blocks on their own grounds are the exceptions, their padding the
// frame's own: the standards section, 64px clear of its neighbours by margin
// (Shivanshu, 2026-11-16), and the contact card (2026-12-21), clear by the
// pricing's own 96px above and its margin below. Both are held to that below,
// and one missing from the page fails.
const FRAMED = "connectivity";
const CARD = "contact-card";

// The articles close the page under the contact card (2026-12-04), as at a
// solution page's foot: the card's own 96px below is the gap between them,
// so they pad nothing above, then 96px below, before the footer.
const ARTICLES = "related-articles";

// The six cards (2026-12-21) have nothing of their own below lg, between their
// neighbours' 96px, and add 64 from lg: 160px as drawn, the most on the page.
const CARDS = "bento";

const measure = (page: Page) =>
  page.locator("main > section:not([data-hero])").evaluateAll((all) =>
    all.map((el) => {
      const style = getComputedStyle(el);
      const ruled = parseFloat(style.borderTopWidth) > 0;
      return {
        label: el.getAttribute("aria-labelledby") ?? el.className,
        above: parseFloat(ruled ? style.marginTop : style.paddingTop),
        below: parseFloat(style.paddingBottom),
        margins: [parseFloat(style.marginTop), parseFloat(style.marginBottom)],
      };
    }),
  );

test("pads every section after the hero by 96px above and below", async ({ page }) => {
  await page.goto("/");
  const all = await measure(page);
  const sections = all.filter(({ label }) => ![FRAMED, CARD, ARTICLES, CARDS].includes(label));
  expect(sections.length).toBeGreaterThanOrEqual(4);
  for (const { label, above, below } of sections) {
    expect({ above, below }, label).toEqual({ above: 96, below: 96 });
  }
  const articles = all.at(-1)!;
  expect(articles.label).toBe(ARTICLES);
  expect({ above: articles.above, below: articles.below, margins: articles.margins }).toEqual({
    above: 0,
    below: 96,
    margins: [0, 0],
  });
  expect(all.at(-2)).toMatchObject({ label: CARD, margins: [0, 96] });
});

test("stands the framed standards section 64px clear of its neighbours", async ({ page }) => {
  await page.goto("/");
  const framed = (await measure(page)).filter((section) => section.label === FRAMED);
  expect(framed).toHaveLength(1);
  expect(framed[0]!.margins).toEqual([64, 64]);
});

test("gives the six cards 160px from lg and 96 below it", async ({ page, isMobile }) => {
  await page.goto("/");
  const own = (await measure(page)).filter((section) => section.label === CARDS);
  const room = isMobile ? 0 : 64;
  expect(own).toEqual([{ label: CARDS, above: room, below: room, margins: [0, 0] }]);
  // As drawn: from the last picture above to the title, and from the last card
  // to the title below it. A title's box starts up to 10px over its letters.
  const drawn = await page.evaluate(() => {
    const section = (label: string) =>
      document.querySelector(`section[aria-labelledby="${label}"]`)!;
    const box = (el: Element) => el.getBoundingClientRect();
    const seen = [...section("hardware").querySelectorAll("img, h3, p, a")].filter((el) =>
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    );
    return [
      box(section("bento").querySelector("h2")!).top -
        Math.max(...seen.map((el) => box(el).bottom)),
      box(section("care").querySelector("h2")!).top -
        box(section("bento").querySelector("ul")!).bottom,
    ];
  });
  const least = isMobile ? 96 : 160;
  for (const gap of drawn) {
    expect(gap).toBeGreaterThanOrEqual(least - 10);
    expect(gap).toBeLessThan(least + 40);
  }
});

test("draws the process sheets square, as every surface on the site is", async ({ page }) => {
  await page.goto("/visit");
  const radii = await page
    .locator("[data-process] > ol > li")
    .evaluateAll((all) =>
      all.map((el) => [
        getComputedStyle(el).borderTopLeftRadius,
        getComputedStyle(el).borderTopRightRadius,
      ]),
    );
  expect(radii).toHaveLength(6);
  radii.flat().forEach((radius) => expect(radius).toBe("0px"));
});
