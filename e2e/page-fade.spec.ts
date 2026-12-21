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
  /** The faintest of the page's own parts, and of what stands round it. */
  content: number;
  around: number;
};

/**
 * What the page did, as the browser told it: one entry each time, however few
 * frames a slow machine draws. CI drew three in an opening of 900ms, and a
 * test that counted frames failed on it (2026-12-19).
 */
type Told = {
  /** How many times an opening started. */
  openings: number;
  /** How many times the router marked a page to fade in. */
  marks: number;
  /** Each part of a page that started to fade, by the page's address. */
  fades: string[];
  /** What opacity each of those set out from. */
  starts: number[];
  /** How long each fade that ran to its end took, in seconds. */
  lengths: number[];
};

type Watched = { __frames: Frame[]; __told: Told };

/** Writes down every frame the page draws, and what it did, from before its own scripts run. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    const told: Told = { openings: 0, marks: 0, fades: [], starts: [], lengths: [] };
    Object.assign(window, { __frames: frames, __told: told } satisfies Watched);

    // Only a mark that was not there before: set and taken off in one go, it
    // is still two records.
    new MutationObserver((records) => {
      for (const { attributeName, oldValue } of records) {
        if (oldValue !== null) continue;
        if (attributeName === "data-solution-opening") told.openings += 1;
        else told.marks += 1;
      }
    }).observe(document, {
      subtree: true,
      attributeFilter: ["data-solution-opening", "data-page-fade"],
      attributeOldValue: true,
    });
    const isFade = ({ target, propertyName }: TransitionEvent) =>
      propertyName === "opacity" && target instanceof Element && target.matches("main > *");
    document.addEventListener("transitionrun", (event) => {
      if (!isFade(event)) return;
      told.fades.push(location.pathname);
      const fade = (event.target as Element)
        .getAnimations()
        .find((it) => (it as CSSTransition).transitionProperty === "opacity")!;
      told.starts.push(Number((fade.effect as KeyframeEffect).getKeyframes()[0]!["opacity"]));
    });
    document.addEventListener("transitionend", (event) => {
      if (isFade(event)) told.lengths.push(event.elapsedTime);
    });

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
    (path) => (window as unknown as Watched).__frames.filter((frame) => frame.path === path),
    path,
  );

const told = (page: Page) => page.evaluate(() => (window as unknown as Watched).__told);

/** Waits out the fade, then gives every frame of `path`. */
async function settled(page: Page, path: string) {
  await expect(page).toHaveURL(path);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll("main > *"), (el) => getComputedStyle(el).opacity),
        ),
      { timeout: 15_000 },
    )
    .not.toContainEqual(expect.stringMatching(/^0/));
  await page.waitForTimeout(300);
  // A transition's events go out with the frame after it: two, to be past them.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return frames(page, path);
}

/** A link in the page's own content, so the menu is no part of this. */
const toQuestions = (page: Page) => page.locator('main a[href="/faq"]').first();

/**
 * Goes on to a page that does fade in, and hears it. For a test that has just
 * found no fade: what it listened with was working.
 */
async function hearsTheNext(page: Page) {
  expect((await told(page)).fades).not.toContain("/faq");
  await toQuestions(page).click();
  await settled(page, "/faq");
  expect((await told(page)).fades, "a fade would have been heard").toContain("/faq");
}

test.beforeEach(async ({ page }) => {
  await watch(page);
  await withConsentDecided(page);
});

test("fades the new page in, gradually, and nothing round it", async ({ page }) => {
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  const seen = await settled(page, "/faq");
  const fading = seen.filter((frame) => frame.content < 1);

  // Every frame further in than the last, so it is one fade and not a flicker.
  for (const [i, frame] of fading.entries())
    if (i) expect(frame.content).toBeGreaterThanOrEqual(fading[i - 1]!.content);
  // One for each part of the page, each run to its end, 900ms on.
  const { fades, starts, lengths } = await told(page);
  expect(fades.length).toBeGreaterThan(0);
  // From nothing. Asked of the fade, not of the first frame drawn: a slow
  // machine's came with the fade 18% in (2026-12-22).
  expect(starts).toEqual(fades.map(() => 0));
  expect(new Set(fades)).toEqual(new Set(["/faq"]));
  expect(lengths).toHaveLength(fades.length);
  for (const length of lengths) expect(length).toBeCloseTo(0.9, 2);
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
  expect(await told(page)).toEqual({ openings: 0, marks: 0, fades: [], starts: [], lengths: [] });
  const seen = await frames(page, "/contact");
  expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
  await hearsTheNext(page);
});

// The visitor has seen that page, and on a phone the swipe has shown it.
test("goes back and forward without one", async ({ page }) => {
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  await settled(page, "/faq");
  await page.evaluate(() => (window as unknown as Watched).__frames.splice(0));
  const { fades } = await told(page);
  expect(fades, "the way there faded").toContain("/faq");

  await page.goBack();
  expect(Math.min(...(await settled(page, "/about")).map((frame) => frame.content))).toBe(1);
  await page.goForward();
  expect(Math.min(...(await settled(page, "/faq")).map((frame) => frame.content))).toBe(1);
  expect((await told(page)).fades, "and nothing since").toEqual(fades);
});

test("never under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  await expectHydrated(page);
  await toQuestions(page).click();
  const seen = await settled(page, "/faq");
  expect((await told(page)).fades).toEqual([]);
  expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);

  await page.goBack();
  await settled(page, "/about");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await hearsTheNext(page);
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

    // It opened, or this would pass on a page that only arrived; and the
    // router had marked the page to fade, so it was the opening that held it.
    const { openings, marks, fades } = await told(page);
    expect(openings).toBe(1);
    expect(marks).toBe(1);
    expect(fades).toEqual([]);
    expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
    await expect(page.locator("html")).not.toHaveAttribute("data-solution-opening");
    await hearsTheNext(page);
  });

  // No opening under reduced motion, and no fade in its place.
  test("arrives at once under reduced motion", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/about");
    await expectHydrated(page);
    await fromTheMenu(page, isMobile);
    const seen = await settled(page, "/solutions/lighting");
    const { openings, fades } = await told(page);
    expect(openings).toBe(0);
    expect(fades).toEqual([]);
    expect(Math.min(...seen.map((frame) => frame.content))).toBe(1);
  });
});
