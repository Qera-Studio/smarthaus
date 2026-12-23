import type { Locator } from "@playwright/test";

import { SITE_SETTINGS } from "../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../sanity/seed/solutions";
import { ui } from "../src/content/ui";
import {
  expectAccessible,
  expectHydrated,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The two pictures that take turns in every solution page's features (Shivanshu,
 * 2026-12-21: "just image changing, new one comes from right to left, always"): 5s
 * each, the slide 1.5s of it. TurningPictures.test.tsx has the clock's edges.
 */

const PAGE = "/solutions/cameras";
const FEATURES = 'section[aria-labelledby="solution-features"]';
const { image, secondImage } = SOLUTION_PAGES.cameras!.features;
const FIRST = image.alt;
const SECOND = secondImage!.alt;
const { stop: STOP, start: START } = ui("en").pictures;
// Shivanshu's numbers again: the component's would bring its stylesheet into a spec.
const TURN_MS = 5000;
const SLIDE_MS = 1500;

const pictures = (page: Page) => page.locator(`${FEATURES} img`);
const button = (page: Page) => page.locator(FEATURES).getByRole("button");
const frame = (page: Page) => pictures(page).first().locator("..");

type Slide = { alt: string; at: number; decoded: boolean };
type Watched = Window & { __slides: Slide[]; __hold?: boolean; __slide?: Animation };

/** Notes every slide the page starts, and holds it at its start when told to. */
async function watch(page: Page) {
  await withConsentDecided(page);
  await page.addInitScript(() => {
    const watched = window as unknown as Watched;
    watched.__slides = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args) {
      const animation = animate.apply(this, args);
      if (this instanceof HTMLImageElement) {
        const decoded = this.complete && this.naturalWidth > 0;
        watched.__slides.push({ alt: this.alt, at: performance.now(), decoded });
        watched.__slide = animation;
        if (watched.__hold) animation.pause();
      }
      return animation;
    };
  });
}
const slides = (page: Page) => page.evaluate(() => (window as unknown as Watched).__slides);
const count = async (page: Page) => (await slides(page)).length;

const toPictures = (page: Page) =>
  frame(page).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

/** Opens a page with its island live; `pass` winds its clock on past the turns. */
async function load(page: Page, path = PAGE) {
  await watch(page);
  await page.clock.install();
  await page.goto(path);
  await expectHydrated(page);
}
/** And with the pictures on screen, both of them loaded. */
async function open(page: Page, path = PAGE) {
  await load(page, path);
  await toPictures(page);
  await expect.poll(() => loaded(page)).toBe(true);
}
/** The second picture's answer is in, a picture or not. */
const loaded = (page: Page) =>
  pictures(page)
    .nth(1)
    .evaluate((img: HTMLImageElement) => img.complete);
const pass = (page: Page, turns: number) => page.clock.runFor(turns * TURN_MS);

/** Three turns' time brings no slide. */
async function expectStill(page: Page) {
  // One that was already on its way is not a new one.
  await page.waitForTimeout(100);
  const before = await count(page);
  await pass(page, 3);
  await page.waitForTimeout(300);
  expect(await count(page)).toBe(before);
}
/** A turn's time brings one. */
async function expectATurn(page: Page) {
  const before = await count(page);
  // Wound again if the browser had not yet said they are on screen.
  await expect(async () => {
    await pass(page, 1);
    await expect.poll(() => count(page), { timeout: 1000 }).toBeGreaterThan(before);
  }).toPass();
}

/**
 * Brings the next slide, held, and reads both pictures at moments of it in shares of
 * the frame's width; set by hand, not timed, so a slow runner reads the same.
 */
async function readSlide(page: Page, moments: number[]) {
  await page.evaluate(() => void ((window as unknown as Watched).__hold = true));
  await expectATurn(page);
  return frame(page).evaluate((el, at) => {
    const watched = window as unknown as Watched;
    const slide = watched.__slide!;
    const coming = (slide.effect as KeyframeEffect).target as HTMLImageElement;
    const last = [...el.querySelectorAll("img")].find((img) => img !== coming)!;
    const box = el.getBoundingClientRect();
    const across = (img: Element) => (img.getBoundingClientRect().x - box.x) / box.width;
    const read = at.map((ms) => {
      slide.currentTime = ms;
      return { coming: across(coming), last: across(last) };
    });
    // Which one paints on top, by the style the browser worked out.
    const layer = (img: Element) => Number(getComputedStyle(img).zIndex) || 0;
    const over = layer(coming) > layer(last);
    const { duration } = slide.effect!.getComputedTiming();
    slide.finish();
    watched.__hold = false;
    return { alt: coming.alt, over, duration, read };
  }, moments);
}

for (const [lang, path] of [
  ["English", PAGE],
  ["Arabic", `/ar${PAGE}`],
] as const) {
  test(`the new picture comes from the right over the last, both ways round, in ${lang}`, async ({
    page,
  }) => {
    await open(page, path);
    const alts = await pictures(page).evaluateAll((all) =>
      all.map((img) => img.getAttribute("alt")),
    );
    expect(alts).toHaveLength(2);
    // The second, and then the first again: from the right each time.
    for (const alt of [alts[1], alts[0]]) {
      const slide = await readSlide(page, [0, 200, 400, 800, SLIDE_MS]);
      expect(slide).toMatchObject({ alt, over: true, duration: SLIDE_MS });
      const [start, early, most, late, end] = slide.read.map(({ coming }) => coming);
      expect(start).toBeCloseTo(1, 2);
      expect(early).toBeGreaterThan(0.5);
      // 80% of the way at 0.4s, and the rest slowly.
      expect(most).toBeGreaterThan(0.18);
      expect(most).toBeLessThan(0.22);
      expect(late).toBeLessThan(0.05);
      expect(late).toBeGreaterThanOrEqual(0);
      expect(end).toBeCloseTo(0, 3);
      // The last one does not move.
      for (const { last } of slide.read) expect(last).toBeCloseTo(0, 3);
    }
  });
}

// The one test on the browser's own clock.
test("a picture has 5s, its slide included, and the first turn waits as long", async ({ page }) => {
  test.slow();
  await watch(page);
  await page.goto(PAGE);
  await expectHydrated(page);
  await toPictures(page);
  const arrived = await page.evaluate(() => performance.now());
  await expect.poll(() => count(page), { timeout: 5 * TURN_MS }).toBeGreaterThanOrEqual(2);
  const [first, second] = await slides(page);
  expect([first!.alt, second!.alt]).toEqual([SECOND, FIRST]);
  // A turn can be late on a slow runner, never early.
  expect(first!.at - arrived).toBeGreaterThan(TURN_MS - 250);
  expect(second!.at - first!.at).toBeGreaterThan(TURN_MS - 250);
  expect(second!.at - first!.at).toBeLessThan(2 * TURN_MS);
});

test("a press on the pictures stops them, and another starts them again", async ({
  page,
  isMobile,
}) => {
  await open(page);
  const press = (target: Locator) => (isMobile ? target.tap() : target.click());
  await expectATurn(page);
  await expect(button(page)).toHaveAccessibleName(STOP);
  await press(button(page));
  await expect(button(page)).toHaveAccessibleName(START);
  await expectStill(page);
  await press(button(page));
  await expect(button(page)).toHaveAccessibleName(STOP);
  await expectATurn(page);
});

test("the keyboard stops and starts them, with its ring round the pictures", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a keyboard's test");
  await open(page);
  await expect(frame(page)).toHaveCSS("outline-style", "none");

  // Reached from the link after it, backwards: a real Tab stop, in order.
  await page.locator(FEATURES).getByRole("link", { name: "See the packages" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(button(page)).toBeFocused();
  await expect(frame(page)).toHaveCSS("outline-style", "solid");
  await expect(frame(page)).toHaveCSS("outline-width", "2px");

  // Drawn, and not clipped: brown-300, just outside each side of the frame.
  // Clear of the nav first: as the bar shrinks after the scroll, its capsule's
  // shadow slides in over the ring's top side, darker the further it has come
  // (one to four steps in 255, 2026-12-23). 140px down, it never reaches it.
  // And the ring is 2px, so on a frame placed a fraction of a pixel off its edges
  // blend with what is next to them, but one whole pixel of it is always the
  // colour itself: each side looks across the ring for it.
  await toPictures(page);
  await frame(page).evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 140));
  const box = (await frame(page).boundingBox())!;
  const shot = await page.screenshot({ scale: "css" });
  const [x, y] = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
  const [top, bottom] = [Math.round(box.y), Math.round(box.y + box.height)];
  const [start, end] = [Math.round(box.x), Math.round(box.x + box.width)];
  const ring = await page.evaluate(
    async ({ b64, sides }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", {
        willReadFrequently: true,
      })!;
      context.drawImage(bitmap, 0, 0);
      return sides.map((points) =>
        points.map(([px, py]) => {
          const [r, g, b] = context.getImageData(px!, py!, 1, 1).data;
          return `rgb(${r}, ${g}, ${b})`;
        }),
      );
    },
    {
      b64: shot.toString("base64"),
      // Three pixels across each side, all outside the frame: the ring and the ground past it.
      sides: [
        [1, 2, 3].map((d) => [x, top - d]),
        [0, 1, 2].map((d) => [x, bottom + d]),
        [1, 2, 3].map((d) => [start - d, y]),
        [0, 1, 2].map((d) => [end + d, y]),
      ],
    },
  );
  const colour = await frame(page).evaluate((el) => getComputedStyle(el).outlineColor);
  for (const side of ring) expect(side).toContain(colour);

  await page.keyboard.press("Space");
  await expect(button(page)).toHaveAccessibleName(START);
  await expectStill(page);
  await page.keyboard.press("Enter");
  await expect(button(page)).toHaveAccessibleName(STOP);
  await expect(button(page)).toBeFocused();
  await expectATurn(page);
});

test("they wait off screen and in a hidden tab, and go on after", async ({ page }) => {
  await load(page);
  // Not reached yet.
  await expectStill(page);
  expect(await count(page)).toBe(0);
  await toPictures(page);
  await expectATurn(page);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(frame(page)).not.toBeInViewport();
  await expectStill(page);
  await toPictures(page);
  await expectATurn(page);

  // A headless page is never hidden for real, so it is told it is.
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    }, hidden);
  await hide(true);
  await expectStill(page);
  await hide(false);
  await expectATurn(page);
});

/** Holds back the second picture's file, and only that one. */
async function holdSecond(page: Page, answer: "late" | "broken") {
  await open(page);
  const file = new URL(
    (await pictures(page).nth(1).getAttribute("src"))!,
    page.url(),
  ).searchParams.get("url")!;
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.searchParams.get("url") === file,
    async (route) => {
      if (answer === "broken")
        return route.fulfill({ contentType: "image/webp", body: "not a picture" });
      await released;
      await route.continue();
    },
  );
  await page.reload();
  await expectHydrated(page);
  await toPictures(page);
  return release;
}

test("no turn comes before the second picture is there to show", async ({ page }) => {
  const release = await holdSecond(page, "late");
  await expectStill(page);
  expect(await count(page)).toBe(0);
  release();
  await expectATurn(page);
  expect((await slides(page))[0]).toMatchObject({ alt: SECOND, decoded: true });
});

test("a second picture that cannot be shown leaves the first where it is", async ({ page }) => {
  await holdSecond(page, "broken");
  // Its answer is in, and it is no picture.
  await expect.poll(() => loaded(page)).toBe(true);
  await expectStill(page);
  expect(await count(page)).toBe(0);
  await expect(pictures(page).nth(0)).toHaveCSS("z-index", "1");
  await expect(pictures(page).nth(1)).toHaveCSS("z-index", "auto");
});

test("moves nothing round it, and both pictures fill the one frame", async ({ page }) => {
  await open(page);
  const boxes = () =>
    page
      .locator(`${FEATURES}, ${FEATURES} h3, ${FEATURES} img, ${FEATURES} button`)
      .evaluateAll((all) =>
        all.map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y + window.scrollY, width, height].map(Math.round);
        }),
      );
  const before = await boxes();
  const { x, width, height } = (await frame(page).boundingBox())!;
  for (const el of [pictures(page).nth(0), pictures(page).nth(1), button(page)]) {
    const box = (await el.boundingBox())!;
    expect([box.x, box.width, box.height].map(Math.round)).toEqual(
      [x, width, height].map(Math.round),
    );
  }
  for (const picture of await pictures(page).all())
    await expect(picture).toHaveCSS("object-fit", "cover");
  await readSlide(page, [SLIDE_MS]);
  expect(await boxes()).toEqual(before);
  await expectNoHorizontalOverflow(page);
});

test("keeps the site's cursor over them", async ({ page }) => {
  await open(page);
  const cursor = (target: Locator) => target.evaluate((el) => getComputedStyle(el).cursor);
  expect(await cursor(button(page))).toBe(await cursor(page.locator(FEATURES)));
});

test("passes axe while they turn", async ({ page }) => {
  await open(page);
  await expectATurn(page);
  await expectAccessible(page, { include: FEATURES });
});

test("every solution page has its two, each with its own words", async ({ page }) => {
  for (const { id } of SITE_SETTINGS.solutionsMenu.items) {
    const { features } = SOLUTION_PAGES[id]!;
    await page.goto(`/solutions/${id}`);
    await expect(button(page), id).toHaveAccessibleName(STOP);
    expect(
      await pictures(page).evaluateAll((all) => all.map((img) => img.getAttribute("alt"))),
      id,
    ).toEqual([features.image.alt, features.secondImage!.alt]);
  }
});

test("reduced motion has the first picture alone, still, with no button", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await load(page);
  await toPictures(page);
  await expectStill(page);
  await expect(pictures(page)).toHaveCount(1);
  await expect(pictures(page)).toHaveAttribute("alt", FIRST);
  await expect(button(page)).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the first picture is there, alone, with no button that does nothing", async ({ page }) => {
    await page.goto(PAGE);
    await expect(pictures(page)).toHaveCount(1);
    await expect(pictures(page)).toHaveAttribute("alt", FIRST);
    await expect(button(page)).toHaveCount(0);
  });
});
