import type { Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
  withoutScrollTimelines,
} from "./checks";

/**
 * The "How a job runs" stack, under the form on /visit (Shivanshu, 2026-12-20;
 * on the homepage until then): six full-screen sheets, each pinned at the top of
 * the screen while the next rises from the bottom edge and covers it.
 *
 * What matters is what only a browser shows: that a sheet really holds still
 * and the next really paints over it, that every sheet's copy and pictures
 * fit the one screen it has (a pinned sheet's foot is otherwise covered
 * before anyone reads it), and that the stack steps aside where it cannot
 * work.
 */

const section = (page: Page) => page.locator("[data-process]");
const sheets = (page: Page) => section(page).locator(":scope > ol > li");

/**
 * Where each sheet sits in the document before sticky moves it: the sheets
 * before it, and the hold after each (Shivanshu, 2026-12-15).
 */
async function naturalTops(page: Page) {
  return section(page)
    .locator(":scope > ol")
    .evaluate((list) => {
      let top = list.getBoundingClientRect().top + window.scrollY;
      return [...list.children].map((sheet) => {
        const at = top;
        top +=
          (sheet as HTMLElement).offsetHeight + parseFloat(getComputedStyle(sheet).marginBlockEnd);
        return at;
      });
    });
}

/**
 * Scrolls, then waits until the page is actually there and has painted.
 * One frame was enough locally; under CI load WebKit had not settled the
 * scroll by then, and the sheets read 17px short of where they would be.
 */
async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await expect
    .poll(() =>
      page.evaluate((top) => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        return Math.abs(window.scrollY - Math.min(top, max));
      }, y),
    )
    .toBeLessThan(1);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}

/**
 * Which sheet paints topmost at a point, or -1 when the page there is not a
 * sheet. Fixed overlays (the nav, the consent banner, back to top) are looked
 * through: they float over everything and say nothing about the stack.
 */
function sheetAt(page: Page, x: number, y: number) {
  return page.evaluate(
    ([px, py]) => {
      const floating = (el: Element | null): boolean =>
        !!el && (getComputedStyle(el).position === "fixed" || floating(el.parentElement));
      const hit = document.elementsFromPoint(px!, py!).find((el) => !floating(el));
      const sheet = hit?.closest("[data-process] > ol > li");
      return sheet ? [...sheet.parentElement!.children].indexOf(sheet) : -1;
    },
    [x, y],
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/visit");
});

test("no sheet's shadow reaches the page beside the stack", async ({ page }) => {
  await page.goto("/visit");
  const clip = await page
    .locator("[data-process] > ol")
    .evaluate((el) => getComputedStyle(el).overflowX);
  expect(clip).toBe("clip");
});

/**
 * A picture's top against its frame's, with its sheet at `rise` of the way
 * on. Scrolled through scrollTo(), which waits until the page is there: two
 * frames alone read the picture 1.61px and 3.52px into a move of more than
 * 15 on the phones' WebKit and Chromium under CI load (PR #72, PR #75).
 */
const at = async (page: Page, sheet: number, rise: number) => {
  const target = await page.evaluate(
    ({ sheet, rise }) => {
      const li = document.querySelectorAll("[data-process] > ol > li")[sheet] as HTMLElement;
      const list = li.parentElement!;
      // Sticky boxes report where they are stuck, so measure from the list,
      // with the hold after each sheet before it.
      const top = list.getBoundingClientRect().top + window.scrollY;
      const step = li.offsetHeight + parseFloat(getComputedStyle(li).marginBlockEnd);
      return top + sheet * step - innerHeight + rise * innerHeight;
    },
    { sheet, rise },
  );
  await scrollTo(page, target);
  return page.evaluate((sheet) => {
    const li = document.querySelectorAll("[data-process] > ol > li")[sheet] as HTMLElement;
    const image = li.querySelector("img")!;
    const frame = image.parentElement!;
    return {
      offset: image.getBoundingClientRect().top - frame.getBoundingClientRect().top,
      spare: image.getBoundingClientRect().height - frame.getBoundingClientRect().height,
      foot: image.getBoundingClientRect().bottom - frame.getBoundingClientRect().bottom,
      // For the failure message alone (see the slide test).
      scrollY,
      sinceLoad: performance.now(),
      progress: image.getAnimations()[0]?.effect?.getComputedTiming().progress,
    };
  }, sheet);
};

test.describe("the pictures' parallax", () => {
  test.beforeEach(async ({ page }) => {
    const supported = await page.evaluate(() => CSS.supports("animation-timeline: view()"));
    test.skip(!supported, "no scroll timelines in this engine: the pictures sit still");
  });

  test("each picture slides down through its frame as its sheet rises", async ({ page }) => {
    // Two sheets, one early and one later in the stack, whose timelines differ.
    for (const sheet of [1, 2]) {
      const early = await at(page, sheet, 0.9);
      const later = await at(page, sheet, 1.4);
      // Visibly, on the last of the rise and while the sheet is pinned:
      // 18.83px on iPhone 17, 24.43px on Galaxy S24 and 55.97px on Desktop
      // Chrome for the second sheet (2026-12-13). It read 5.76px on CI when
      // the early reading came before the banner's 236px arrived in the
      // scroll padding, which the timeline took for its inset (see the
      // banner test below); the message carries both readings.
      expect(later.offset - early.offset, JSON.stringify({ sheet, early, later })).toBeGreaterThan(
        15,
      );
      // At rest in its place by the time the next sheet has covered it.
      const rest = await at(page, sheet, 2.05);
      expect(Math.abs(rest.offset)).toBeLessThan(2);
    }
  });

  // The page's scroll padding carries the consent banner's height, which
  // arrives after hydration. A view() left at its default inset takes that
  // padding, so the slide began 236px early in a reading taken before it
  // arrived (CI, 2026-12-13).
  test("the consent banner's height does not move a picture", async ({ page }) => {
    const before = await at(page, 1, 1.2);
    await page.evaluate(async () => {
      document.documentElement.style.setProperty("--consent-block-size", "400px");
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const after = await at(page, 1, 1.2);
    expect(Math.abs(after.offset - before.offset), JSON.stringify({ before, after })).toBeLessThan(
      0.5,
    );
  });

  test("no frame ever shows past its picture", async ({ page }) => {
    for (const rise of [0.2, 0.5, 0.8, 1]) {
      const { offset, foot } = await at(page, 1, rise);
      expect(offset).toBeLessThanOrEqual(0.5);
      expect(foot).toBeGreaterThanOrEqual(-0.5);
    }
  });
});

test.describe("the pictures where there are no scroll timelines", () => {
  test("each sits still in its frame, filling it", async ({ page }) => {
    await withoutScrollTimelines(page);
    for (const rise of [0.5, 1, 1.4]) {
      const { offset, spare } = await at(page, 1, rise);
      expect(Math.abs(offset)).toBeLessThan(0.5);
      expect(Math.abs(spare)).toBeLessThan(0.5);
    }
  });
});

test("renders six sheets with their headings in order", async ({ page }) => {
  await expect(sheets(page)).toHaveCount(6);
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText([
    "From the first visit to the years after it",
    "Site visit",
    "Proposal",
    "Installation",
    "Handover",
    "Care",
  ]);
});

test("keeps the page to one h1 and titles the section with an h2", async ({ page }) => {
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    section(page).getByRole("heading", { level: 2, name: "How a job runs" }),
  ).toBeAttached();
});

test("passes axe accessibility checks", async ({ page }) => {
  await expectAccessible(page);
});

test("no em dashes in the copy", async ({ page }) => {
  await expectNoEmDash(section(page));
});

test("each sheet is one screen tall, and its copy and pictures fit inside it", async ({ page }) => {
  const viewport = page.viewportSize()!;
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const sizes = await sheets(page).evaluateAll((all) =>
    all.map((sheet) => {
      const box = sheet.getBoundingClientRect();
      const floor = box.bottom - parseFloat(getComputedStyle(sheet).paddingBlockEnd);
      const parts = [...sheet.children].map((child) => child.getBoundingClientRect());
      return {
        height: box.height,
        width: box.width,
        overflow: Math.max(...parts.map((part) => part.bottom - floor)),
        // The smallest picture, so a frame squeezed to nothing fails. Its
        // frames are the children holding a picture: the intro's index is
        // a child too, hidden below lg.
        frame: Math.min(
          ...[...sheet.children]
            .filter((child) => child.querySelector("img"))
            .map((frame) => frame.getBoundingClientRect().height),
          Infinity,
        ),
      };
    }),
  );
  for (const sheet of sizes) {
    expect(Math.abs(sheet.height - viewport.height)).toBeLessThanOrEqual(1);
    expect(sheet.width).toBe(clientWidth);
    expect(sheet.overflow).toBeLessThanOrEqual(1);
    expect(sheet.frame).toBeGreaterThanOrEqual(80);
  }
});

test("on a phone, a pinned sheet's copy and pictures stop above the floating nav", async ({
  page,
}) => {
  test.skip(page.viewportSize()!.width >= 1024, "the nav is a top capsule from lg");
  const tops = await naturalTops(page);
  // The site header is the floating bar below lg. Its top edge is the line
  // the copy must stay above; a locator that found something else would put
  // it near the top of the screen, so that is checked first.
  const navTop = await page
    .locator("header")
    .first()
    .evaluate((nav) => nav.getBoundingClientRect().top);
  expect(navTop).toBeGreaterThan(page.viewportSize()!.height / 2);
  for (const [index, top] of tops.entries()) {
    await scrollTo(page, top);
    const lowest = await sheets(page)
      .nth(index)
      .evaluate((sheet) =>
        Math.max(...[...sheet.children].map((child) => child.getBoundingClientRect().bottom)),
      );
    expect(lowest).toBeLessThanOrEqual(navTop);
  }
});

test("a sheet holds still while the next rises over it from the bottom", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  const tops = await naturalTops(page);

  // Halfway through the second sheet's arrival.
  await scrollTo(page, tops[1]! - height / 2);
  const boxes = await sheets(page).evaluateAll((all) =>
    all.slice(0, 2).map((sheet) => sheet.getBoundingClientRect().top),
  );
  expect(Math.abs(boxes[0]!)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxes[1]! - height / 2)).toBeLessThanOrEqual(1);
  expect(await sheetAt(page, width / 2, height / 4)).toBe(0);
  expect(await sheetAt(page, width / 2, (height * 3) / 4)).toBe(1);

  // Arrived: the second covers the first entirely.
  await scrollTo(page, tops[1]!);
  expect(await sheetAt(page, width / 2, height / 4)).toBe(1);
  expect(await sheetAt(page, width / 2, (height * 3) / 4)).toBe(1);
  await expectNoHorizontalOverflow(page);
});

test("ends on Care, then the stack leaves together", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  const tops = await naturalTops(page);

  await scrollTo(page, tops[5]!);
  expect(await sheetAt(page, width / 2, height / 2)).toBe(5);

  // Half a screen on: every sheet has gone up with the last one, and the
  // lower half of the screen is the next section.
  await scrollTo(page, tops[5]! + height / 2);
  const bottoms = await sheets(page).evaluateAll((all) =>
    all.map((sheet) => sheet.getBoundingClientRect().bottom),
  );
  bottoms.forEach((bottom) => expect(bottom).toBeLessThanOrEqual(height / 2 + 1));
  expect(await sheetAt(page, width / 2, (height * 3) / 4)).toBe(-1);
});

test("starts where the section above ends: no overlap, and no animation on it", async ({
  page,
}) => {
  const above = section(page).locator("xpath=preceding-sibling::*[1]");
  const [aboveBottom, top] = await Promise.all([
    above.evaluate((el) => el.getBoundingClientRect().bottom),
    section(page).evaluate((el) => el.getBoundingClientRect().top),
  ]);
  expect(top).toBeGreaterThanOrEqual(aboveBottom - 1);
  await expect(above).toHaveCSS("animation-name", "none");
});

test("the last sheet meets the footer, with no light stripe between two darks", async ({
  page,
}) => {
  const [foot, head] = await Promise.all([
    sheets(page)
      .last()
      .evaluate((el) => el.getBoundingClientRect().bottom),
    page.locator("footer").evaluate((el) => el.getBoundingClientRect().top),
  ]);
  expect(Math.abs(head - foot)).toBeLessThanOrEqual(1);
});

// Six screens below the form, the bar's own button is the way back to it.
test("the bar's button brings a visitor back up to the form, their answers kept", async ({
  page,
}) => {
  await expectHydrated(page);
  await page.getByLabel("Name", { exact: true }).fill("Amal Haddad");
  await scrollTo(page, (await naturalTops(page))[2]!);
  await expect(page.locator("main form")).not.toBeInViewport();
  await page.locator('[data-site-nav] a[href="/visit"]').first().click();
  await expect(page.locator("main form")).toBeInViewport();
  await expect(page.locator("h1")).toBeInViewport();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Amal Haddad");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("lays the sheets out one after another, with nothing pinned", async ({ page }) => {
    await page.goto("/visit");
    const styles = await sheets(page).evaluateAll((all) =>
      all.map((sheet) => getComputedStyle(sheet).position),
    );
    expect(styles).toEqual(Array(6).fill("static"));
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("a short screen", () => {
  test("stops pinning when a sheet could not fit, and gives the pictures their own height", async ({
    page,
  }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
    const sizes = await sheets(page).evaluateAll((all) =>
      all.map((sheet) => ({
        position: getComputedStyle(sheet).position,
        frames: [...sheet.children]
          .filter((child) => child.querySelector("img"))
          .map((frame) => frame.getBoundingClientRect().height),
      })),
    );
    for (const sheet of sizes) {
      expect(sheet.position).toBe("static");
      sheet.frames.forEach((frame) => expect(frame).toBeGreaterThan(80));
    }
  });
});

// On the homepage the section before was once held still under the first sheet,
// which rose at 80% and grew to fill the screen. Both were removed (Shivanshu,
// 2026-12-12): the form scrolls away as any section does, and the first sheet
// rises and pins whole, as every later one does.
test.describe("no hold and no snap", () => {
  const form = (page: Page) => page.locator("main form");

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/visit");
    await expectHydrated(page);
  });

  test("the form scrolls away under the first sheet's rise", async ({ page }) => {
    const { height } = page.viewportSize()!;
    const [top] = await naturalTops(page);
    const foot = () => form(page).evaluate((el) => el.getBoundingClientRect().bottom);
    await scrollTo(page, top! - height / 2);
    const before = await foot();
    await scrollTo(page, top! - height / 4);
    expect(Math.abs(before - (await foot()) - height / 4)).toBeLessThanOrEqual(1);
    await expect(form(page)).toHaveCSS("position", "static");
  });

  test("the first sheet rises at its full width, and nothing marks it", async ({ page }) => {
    const [top] = await naturalTops(page);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    for (const at of [0.5, 0.1]) {
      await scrollTo(page, top! - page.viewportSize()!.height * at);
      expect(
        await sheets(page)
          .first()
          .evaluate((el) => el.getBoundingClientRect().width),
      ).toBe(clientWidth);
    }
    await expect(sheets(page).first()).not.toHaveAttribute("data-snap", /.*/);
  });
});
