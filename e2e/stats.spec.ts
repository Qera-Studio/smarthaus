import type { Page } from "@playwright/test";

import { HOME_PAGE } from "../sanity/seed/home-page";
import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";

/**
 * "The work so far", above the hardware. What only a browser shows:
 * the line across the column, filling in one character at a time as it rises
 * up the screen, with the title read and not shown (Shivanshu, 2026-12-21),
 * and under it the four figures, two by two on a phone and from lg one row from
 * edge to edge, with nothing round them (2026-12-12).
 */

const section = (page: Page) => page.getByRole("region", { name: "The work so far" });
const statement = (page: Page) => page.locator("[data-stats-statement]");

const cards = (page: Page) => section(page).getByRole("listitem");

const boxes = async (page: Page) =>
  cards(page).evaluateAll((all) =>
    all.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );

/**
 * Scrolls the line to a point of its pass through the screen: 0 as its top
 * meets the foot of the screen, 0.5 with its middle on the screen's middle.
 * The fill runs from 0.1 to 0.5 of that pass. Two frames let the scroll
 * timeline catch up.
 */
const place = async (page: Page, progress: number) => {
  await statement(page).evaluate((el, at) => {
    const r = el.getBoundingClientRect();
    const top = innerHeight - at * (innerHeight + r.height);
    window.scrollBy({ top: r.top - top, behavior: "instant" });
  }, progress);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
};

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

test("sits directly after the hero, then the standards, the process cards and the hardware", async ({
  page,
}) => {
  // 2026-11-14, at Shivanshu's call: "The work so far" above the hardware.
  // 2026-11-16: the standards section goes between them. 2026-12-12: the
  // hardware is a section of its own again. 2026-12-20: the three process
  // cards come above it, from the solution pages, and the Process sheets that
  // followed it are /visit's. 2026-12-21: the bento follows the hardware.
  const around = await page.locator('main > section[aria-labelledby="stats"]').evaluate((el) => {
    const cards = el.nextElementSibling?.nextElementSibling;
    const hardware = cards?.nextElementSibling;
    return {
      before: el.previousElementSibling?.getAttribute("aria-labelledby"),
      next: el.nextElementSibling?.getAttribute("aria-labelledby"),
      then: cards?.getAttribute("aria-labelledby"),
      last: hardware?.getAttribute("aria-labelledby"),
      after: hardware?.nextElementSibling?.getAttribute("aria-labelledby"),
    };
  });
  expect(around).toEqual({
    before: "hero-title",
    next: "connectivity",
    then: "process-cards",
    last: "hardware",
    after: "bento",
  });
});

test("shows the four figures, number first", async ({ page }) => {
  await expect(cards(page)).toHaveText([
    "150+ Households we've worked for",
    "200+ Homes we've fitted",
    "350+ Systems installed",
    "90% Care plans renewed for another year",
  ]);
});

test("draws the figures two by two below lg and from lg in one row, edge to edge", async ({
  page,
}) => {
  const [a, b, c, d] = await boxes(page);
  const lg = await page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches);
  if (lg) {
    const edges = (await section(page).locator("ul").boundingBox())!;
    for (const box of [b, c, d]) expect(box!.y).toBeCloseTo(a!.y, 0);
    expect(b!.x).toBeGreaterThan(a!.x + a!.width);
    expect(c!.x).toBeGreaterThan(b!.x + b!.width);
    expect(d!.x).toBeGreaterThan(c!.x + c!.width);
    expect(a!.x).toBeCloseTo(edges.x, 0);
    expect(d!.x + d!.width).toBeCloseTo(edges.x + edges.width, 0);
  } else {
    for (const box of [b, c, d]) expect(box!.width).toBeCloseTo(a!.width, 0);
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

/** The line's characters, counted row by row as the browser breaks it. */
const rows = (page: Page) =>
  statement(page).evaluate((el) => {
    const counts: number[] = [];
    let top = NaN;
    for (const span of el.querySelectorAll("span")) {
      const at = span.getBoundingClientRect().top;
      if (Math.abs(at - top) < 8) counts[counts.length - 1]! += span.textContent!.length;
      else counts.push(span.textContent!.length);
      top = at;
    }
    return counts;
  });

for (const path of ["/", "/ar"]) {
  // Shivanshu, 2026-12-21: 8px larger, on the start edge, its lines about 50
  // characters longer.
  test(`runs the line from the column's start edge at 32px, on ${path}`, async ({ page }) => {
    await page.goto(path);
    const { line, column, size, rule } = await page.locator("[data-stats]").evaluate((el) => {
      const p = el.querySelector("[data-stats-statement]")!;
      const rtl = getComputedStyle(el).direction === "rtl";
      const edges = (r: DOMRect) => ({
        start: rtl ? -r.right : r.left,
        width: r.width,
        bottom: r.bottom,
      });
      return {
        line: edges(p.getBoundingClientRect()),
        column: edges(el.querySelector("ul")!.getBoundingClientRect()),
        size: getComputedStyle(p).fontSize,
        rule: getComputedStyle(el).borderTopWidth,
      };
    });
    expect(size).toBe("32px");
    expect(rule).toBe("0px");
    expect(line.start).toBeCloseTo(column.start, 0);
    // The whole column, up to what it is at 1440.
    expect(line.width).toBeCloseTo(Math.min(column.width, 1392), 0);
    await expectNoHorizontalOverflow(page);
  });

  test(`no word of the line runs past it, on ${path}`, async ({ page }) => {
    await page.goto(path);
    const past = await statement(page).evaluate((el) => {
      const box = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll("span"))
        .map((span) => span.getBoundingClientRect())
        .filter((r) => r.left < box.left - 1 || r.right > box.right + 1).length;
    });
    expect(past).toBe(0);
  });
}

test("breaks the line at about 100 characters at 1440, its last row never one word", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a wide screen's");
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const counts = await rows(page);
    const last = counts.pop()!;
    // Spaces are not spans, so a row of 100 characters counts about 82.
    for (const count of counts) expect(count).toBeGreaterThan(70);
    expect(last).toBeGreaterThan(10);
  }
});

test("reads its title, and shows none", async ({ page }) => {
  const title = section(page).getByRole("heading", { level: 2 });
  await expect(title).toHaveText("The work so far");
  const [box, own] = [(await title.boundingBox())!, (await section(page).boundingBox())!];
  expect([box.width, box.height]).toEqual([1, 1]);
  // Pinned inside its own section, not at the head of the page.
  expect(box.y).toBeGreaterThanOrEqual(own.y - 1);
  expect(box.y).toBeLessThan(own.y + own.height);
});

test("draws each figure on the canvas, with no rule and no box", async ({ page }) => {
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
  edges.forEach((edge) => expect(edge).toEqual(["rgba(0, 0, 0, 0)", "0px", "0px", "0px", "0px"]));
});

test("sets each figure larger than the line above it", async ({ page }) => {
  const size = (locator: ReturnType<typeof section>) =>
    locator.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const line = await size(statement(page));
  const figure = await size(section(page).locator("[data-stat-value]").first());
  expect(figure).toBeGreaterThan(line);
});

test("is accessible, and fits the screen", async ({ page }) => {
  // Once the line has filled, so the scan reads it at its own ink.
  await place(page, 0.6);
  await expect(statement(page).locator("span").last()).toHaveCSS("opacity", "1");
  await expectAccessible(page, { include: "[data-stats]" });
  await expectNoHorizontalOverflow(page);
  await expectNoEmDash(section(page));
});

test("the figures are 40px apart down and 24px across on a phone, spread out from lg", async ({
  page,
}) => {
  const grid = section(page).locator("ul");
  const [row, column, justify] = await grid.evaluate((el) => [
    getComputedStyle(el).rowGap,
    getComputedStyle(el).columnGap,
    getComputedStyle(el).justifyContent,
  ]);
  const lg = await page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches);
  if (lg) {
    expect(justify).toBe("space-between");
    expect(column).toBe("32px");
  } else {
    expect([row, column]).toEqual(["40px", "24px"]);
  }
});

test.describe("the line above the figures", () => {
  const opacities = (page: Page) =>
    statement(page)
      .locator("span")
      .evaluateAll((all) => all.map((el) => Number(getComputedStyle(el).opacity)));

  test("reads as one sentence", async ({ page }) => {
    // The seed's, so the pin moves with the copy (2.2.0 lengthened it).
    await expect(statement(page)).toHaveText(HOME_PAGE.stats.statement);
  });

  test("fills in one character at a time as it rises, and stays whole above the middle", async ({
    page,
  }) => {
    const timelines = await page.evaluate(() => CSS.supports("animation-timeline: view()"));
    test.skip(!timelines, "no scroll timelines in this engine: the line is simply whole");
    await place(page, 0.05);
    expect(new Set(await opacities(page))).toEqual(new Set([0.3]));

    // Half way: the start filled, the end still faint, never ahead of itself.
    await place(page, 0.3);
    const half = await opacities(page);
    expect(half[0]).toBe(1);
    expect(half.at(-1)).toBe(0.3);
    expect([...half].sort((x, y) => y - x)).toEqual(half);

    await place(page, 0.6);
    expect(new Set(await opacities(page))).toEqual(new Set([1]));
    // And back again on the way up.
    await place(page, 0.05);
    expect((await opacities(page))[0]).toBe(0.3);
  });

  test("is accessible in Arabic once filled, a word to a span, which axe measures", async ({
    page,
  }) => {
    // axe passes over a span of one letter, so the English scan above cannot
    // speak for the filled line's contrast; the Arabic's words it measures.
    await page.goto("/ar");
    await place(page, 0.6);
    await expect(statement(page).locator("span").last()).toHaveCSS("opacity", "1");
    await expectAccessible(page, { include: "[data-stats]" });
  });

  test.describe("under reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("is whole wherever it is", async ({ page }) => {
      await place(page, 0.05);
      expect(new Set(await opacities(page))).toEqual(new Set([1]));
    });
  });
});
