import type { Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";

/**
 * "By the numbers", under the hardware carousel. What only a browser shows:
 * the title over the figures, the four figures one width, two by two on a
 * phone and in one row from lg, each a large number on a hairline with no
 * box round it (2026-12-12: four tinted cards read as one card repeated).
 */

const section = (page: Page) => page.getByRole("region", { name: "By the numbers" });
const cards = (page: Page) => section(page).getByRole("listitem");

const boxes = async (page: Page) =>
  cards(page).evaluateAll((all) =>
    all.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await section(page).scrollIntoViewIfNeeded();
});

test.describe("the figures' roll", () => {
  const first = (page: Page) => section(page).locator("[data-stat-value]").first();
  const roll = (page: Page) => first(page).getAttribute("data-roll");

  test("waits at zero off screen, rolls up on arrival, and leaves the real figure", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectHydrated(page);
    // beforeEach came here once already, on the page before this one.
    await expect.poll(() => roll(page)).toBe("0+");
    await expect(first(page)).toHaveText("150+");

    await first(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect.poll(() => roll(page).then((v) => v !== "0+")).toBe(true);
    // The real figure throughout, and the drawn one gone at the end.
    await expect(first(page)).toHaveText("150+");
    await expect(first(page)).not.toHaveAttribute("data-roll", /.*/, { timeout: 4_000 });
    await expect(first(page)).toHaveCSS("color", /rgb\(/);
  });

  test("while it rolls, only the drawn digits show", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectHydrated(page);
    await expect.poll(() => roll(page)).toBe("0+");
    const style = await first(page).evaluate((el) => ({
      ink: getComputedStyle(el).color,
      drawn: getComputedStyle(el, "::after").content,
      drawnInk: getComputedStyle(el, "::after").color,
    }));
    expect(style.ink).toBe("rgba(0, 0, 0, 0)");
    expect(style.drawn).toContain("0+");
    expect(style.drawnInk).not.toBe(style.ink);
  });

  test("the running digits are hazy and blurred, and end in focus", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectHydrated(page);
    await expect.poll(() => roll(page)).toBe("0+");
    await first(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(first(page)).toHaveAttribute("data-rolling", "");
    const blur = await first(page).evaluate((el) => {
      const [animation] = el.getAnimations({ subtree: true });
      animation!.pause();
      animation!.currentTime = 0;
      const s = getComputedStyle(el, "::after");
      const seen = { filter: s.filter, opacity: s.opacity };
      animation!.play();
      return seen;
    });
    expect(blur.filter).toBe("blur(8px)");
    expect(blur.opacity).toBe("0.5");
    await expect(first(page)).not.toHaveAttribute("data-rolling", "", { timeout: 4_000 });
  });

  test("a print of the page gets the real figures", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectHydrated(page);
    await expect.poll(() => roll(page)).toBe("0+");
    await page.emulateMedia({ media: "print" });
    await expect(first(page)).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  });

  test.describe("under reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the figures simply stand", async ({ page }) => {
      await page.goto("/");
      await expectHydrated(page);
      await expect(first(page)).not.toHaveAttribute("data-roll", /.*/);
      await expect(first(page)).toHaveText("150+");
    });
  });
});

test("sits directly after the hero, then the standards, then the hardware carousel", async ({
  page,
}) => {
  // 2026-11-14, at Shivanshu's call: "By the numbers" above the hardware.
  // 2026-11-16: the standards section goes between them. 2026-12-12: the
  // hardware is a section of its own again, no longer held by the Process
  // stack, which follows it.
  const around = await page.locator('main > section[aria-labelledby="stats"]').evaluate((el) => {
    const hardware = el.nextElementSibling?.nextElementSibling;
    return {
      before: el.previousElementSibling?.getAttribute("aria-labelledby"),
      next: el.nextElementSibling?.getAttribute("aria-labelledby"),
      then: hardware?.getAttribute("aria-labelledby"),
      after: hardware?.nextElementSibling?.hasAttribute("data-process"),
    };
  });
  expect(around).toEqual({
    before: "hero-title",
    next: "connectivity",
    then: "hardware",
    after: true,
  });
});

test("shows the four figures, number first", async ({ page }) => {
  await expect(cards(page)).toHaveText([
    "150+ Residential clients served",
    "200+ Homes fitted in residential deals",
    "350+ Systems installed in all segments",
    "90% Contract renewal rate for annual maintenance packages",
  ]);
});

test("draws the figures two by two below lg and in one row from lg, all one width", async ({
  page,
}) => {
  const [a, b, c, d] = await boxes(page);
  for (const box of [b, c, d]) expect(box!.width).toBeCloseTo(a!.width, 0);
  const lg = await page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches);
  if (lg) {
    for (const box of [b, c, d]) expect(box!.y).toBeCloseTo(a!.y, 0);
    expect(b!.x).toBeGreaterThan(a!.x);
    expect(c!.x).toBeGreaterThan(b!.x);
    expect(d!.x).toBeGreaterThan(c!.x);
  } else {
    expect(b!.y).toBeCloseTo(a!.y, 0);
    expect(d!.y).toBeCloseTo(c!.y, 0);
    expect(c!.y).toBeGreaterThan(a!.y + a!.height - 1);
    expect(c!.x).toBeCloseTo(a!.x, 0);
    expect(d!.x).toBeCloseTo(b!.x, 0);
  }
});

test("keeps every label inside its figure", async ({ page }) => {
  const overflowing = await cards(page).evaluateAll((all) =>
    all.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent),
  );
  expect(overflowing).toEqual([]);
});

test("puts the title above the figures, at their start edge", async ({ page }) => {
  const heading = (await section(page).getByRole("heading", { level: 2 }).boundingBox())!;
  const [first] = await boxes(page);
  expect(first!.y).toBeGreaterThanOrEqual(heading.y + heading.height);
  expect(first!.x).toBeCloseTo(heading.x, 0);
});

test("draws each figure on the canvas under a 1px hairline, with no box", async ({ page }) => {
  const edges = await cards(page).evaluateAll((all) =>
    all.map((el) => {
      const style = getComputedStyle(el);
      return [
        style.backgroundColor,
        style.borderTopWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
        style.paddingLeft,
      ];
    }),
  );
  edges.forEach((edge) => expect(edge).toEqual(["rgba(0, 0, 0, 0)", "1px", "0px", "0px", "0px"]));
});

test("sets each figure larger than the section's title", async ({ page }) => {
  const size = (locator: ReturnType<typeof section>) =>
    locator.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const title = await size(section(page).getByRole("heading", { level: 2 }));
  const figure = await size(section(page).locator("[data-stat-value]").first());
  expect(figure).toBeGreaterThan(title);
});

test("is accessible, and fits the screen", async ({ page }) => {
  await expectAccessible(page, { include: "[data-stats]" });
  await expectNoHorizontalOverflow(page);
  await expectNoEmDash(section(page));
});

test("the figures are 40px apart down, and 24px across, 32px from lg", async ({ page }) => {
  const grid = section(page).locator("ul");
  const [row, column] = await grid.evaluate((el) => [
    getComputedStyle(el).rowGap,
    getComputedStyle(el).columnGap,
  ]);
  const lg = await page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches);
  expect(row).toBe("40px");
  expect(column).toBe(lg ? "32px" : "24px");
});
