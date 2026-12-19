import { SOLUTION_PAGES } from "../sanity/seed/solutions";
import { expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * Going from page to page, the new page's content fades in under a nav, a
 * contact bar and a footer that stand still (Shivanshu, 2026-12-19). Every
 * other spec runs with it off (e2e/fixtures.ts, pageFade).
 */
test.use({ pageFade: true });

type Frame = {
  at: number;
  path: string;
  opening: boolean;
  /** The faintest of the page's own parts, and of what stands round it. */
  content: number;
  around: number;
};

/** Writes down every frame the page draws, from before its own scripts run. */
async function watchFrames(page: Page) {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    (window as unknown as { __frames: Frame[] }).__frames = frames;
    const faintest = (selector: string) =>
      Math.min(
        1,
        ...Array.from(document.querySelectorAll(selector), (el) =>
          Number(getComputedStyle(el).opacity),
        ),
      );
    const draw = (at: number) => {
      frames.push({
        at,
        path: location.pathname,
        opening: document.documentElement.hasAttribute("data-solution-opening"),
        content: faintest("main > *"),
        around: faintest("main, header, footer, aside"),
      });
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
}

const frames = (page: Page, path: string) =>
  page.evaluate(
    (path) =>
      (window as unknown as { __frames: Frame[] }).__frames.filter((frame) => frame.path === path),
    path,
  );

/** Waits out the fade, then gives every frame of `path`. */
async function settled(page: Page, path: string) {
  await expect(page).toHaveURL(path);
  await expect
    .poll(() =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll("main > *"), (el) => getComputedStyle(el).opacity),
      ),
    )
    .not.toContainEqual(expect.stringMatching(/^0/));
  await page.waitForTimeout(300);
  return frames(page, path);
}

/** A link in the page's own content, so the menu is no part of this. */
const toQuestions = (page: Page) => page.locator('main a[href="/faq"]').first();

test.beforeEach(async ({ page }) => {
  await watchFrames(page);
  await withConsentDecided(page);
});

test("fades the new page in, gradually, and nothing round it", async ({ page }) => {
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  const seen = await settled(page, "/faq");
  const fading = seen.filter((frame) => frame.content < 1);

  expect(fading[0]!.content, "starts from nothing").toBeLessThan(0.15);
  // Every frame further in than the last, so it is one fade and not a flicker.
  for (const [i, frame] of fading.entries())
    if (i) expect(frame.content).toBeGreaterThanOrEqual(fading[i - 1]!.content);
  // 900ms, give or take the frames a busy machine drops.
  const length = fading.at(-1)!.at - fading[0]!.at;
  expect(length).toBeGreaterThan(600);
  expect(length).toBeLessThan(1400);
  // The nav, the contact bar and the footer stay as they are.
  expect(Math.min(...seen.map((frame) => frame.around))).toBe(1);
  expect(seen.at(-1)!.content).toBe(1);
});

test("leaves the page as it was once it is over, so glass and sticky sheets work", async ({
  page,
}) => {
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  await settled(page, "/faq");
  const running = await page.evaluate(
    () => document.querySelector("main")!.getAnimations({ subtree: false }).length,
  );
  expect(running).toBe(0);
  for (const part of await page.locator("main > *").all()) {
    await expect(part).toHaveCSS("opacity", "1");
  }
});

test("shows a page loaded whole at once: there is nothing to come from", async ({ page }) => {
  await page.goto("/contact");
  await expectHydrated(page);
  await page.waitForTimeout(500);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-fade");
  const seen = await frames(page, "/contact");
  expect(seen.length).toBeGreaterThan(5);
  expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
});

// The visitor has seen that page, and on a phone the swipe has shown it.
test("goes back and forward without one", async ({ page }) => {
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  await settled(page, "/faq");
  await page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames.splice(0));

  await page.goBack();
  expect(Math.min(...(await settled(page, "/about")).map((frame) => frame.content))).toBe(1);
  await page.goForward();
  expect(Math.min(...(await settled(page, "/faq")).map((frame) => frame.content))).toBe(1);
});

test("never under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  const seen = await settled(page, "/faq");
  expect(seen.length).toBeGreaterThan(5);
  expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
});

// A solution opened from the menu has a way in of its own: its picture grows
// into the page. A fade over that would dim the picture as it lands.
test.describe("under the solution opening", () => {
  async function fromTheMenu(page: Page, isMobile: boolean) {
    const header = page.locator("header");
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await header
        .getByRole("button", { name: "Solutions", exact: true })
        .filter({ visible: true })
        .tap();
      await expect(header).toHaveAttribute("data-sub", "true");
    } else {
      await header.getByRole("button", { name: "Solutions", exact: true }).hover();
      await expect(header).toHaveAttribute("data-menu", /hover/);
    }
    const link = header.getByRole("link", { name: "Lighting" }).filter({ visible: true });
    await (isMobile ? link.tap() : link.click());
  }

  test("plays the opening with no fade over it", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about");
    await expectHydrated(page);
    expect(await page.evaluate(() => typeof document.startViewTransition)).toBe("function");
    await fromTheMenu(page, isMobile);
    const seen = await settled(page, "/solutions/lighting");
    await expect(page.locator("h1")).toHaveText(SOLUTION_PAGES.lighting!.title);

    // It opened, or this would pass on a page that only arrived.
    expect(seen.filter((frame) => frame.opening).length).toBeGreaterThan(5);
    expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
  });

  // No opening under reduced motion, and no fade in its place.
  test("arrives at once under reduced motion", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/about");
    await expectHydrated(page);
    await fromTheMenu(page, isMobile);
    const seen = await settled(page, "/solutions/lighting");
    expect(seen.some((frame) => frame.opening)).toBe(false);
    expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
  });
});
