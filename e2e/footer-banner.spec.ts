import { test, expect, type Page } from "./fixtures";
import { expectHydrated, withConsentDecided } from "./checks";

/**
 * The footer under the cookie banner. While the banner shows, the footer makes
 * room so its last links scroll clear of it (WCAG 2.4.11), and makes it above
 * the wordmark, not below: the wordmark is a picture, not a link, so it keeps
 * its place at the footer's foot and lies under the banner (Shivanshu,
 * 2026-12-12: "why is the wordmark lifted up?"). Before, the room was the
 * footer's padding, and the wordmark rose with everything above it.
 */

/** Scrolled to the end, with the banner up and its height published. */
async function atTheEnd(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("[data-consent-banner]")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.documentElement.style.getPropertyValue("--consent-card-block-size"),
      ),
    )
    .not.toBe("");
  return measureTheEnd(page);
}

/**
 * The footer at the page's end: what lies under the banner, back-to-top, or
 * the chat's corner above it (the launcher, or before the script the WhatsApp
 * square), which float there at every scroll position.
 */
async function measureTheEnd(page: Page) {
  // Twice, a frame apart: the end can move once the banner's room is made.
  for (let i = 0; i < 2; i += 1) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  return page.evaluate(() => {
    const box = (el: Element) => el.getBoundingClientRect();
    const footer = document.querySelector("footer")!;
    const covers = [
      document.querySelector("[data-consent-banner]"),
      document.querySelector('[aria-label="Back to top"], [aria-label="العودة إلى الأعلى"]'),
      ...document.querySelectorAll(
        'aside[aria-label="Talk to our team"] > *, aside[aria-label="تحدث مع فريقنا"] > *',
      ),
    ]
      .filter((el): el is Element => el !== null && box(el).height > 0)
      .map(box);
    const under = [...footer.querySelectorAll("a, button")]
      .map((el) => ({ el, r: box(el) }))
      .filter(({ r }) => r.height > 0 && r.bottom > 0)
      .filter(({ r }) =>
        covers.some(
          (c) => r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top,
        ),
      )
      .map(({ el }) => (el.textContent ?? "").trim() || el.getAttribute("aria-label"));
    return {
      wordmarkGap: box(footer).bottom - box(footer.querySelector("svg[viewBox*='865']")!).bottom,
      padding: parseFloat(getComputedStyle(footer).paddingBlockEnd),
      footerHeight: Math.round(box(footer).height),
      under,
    };
  });
}

// 880 to about 930px tall is where the footer's content, with the banner's
// room made, is a little taller than the screen: a cap of one screen spilled
// it, the wordmark down toward the footer's edge and past it, and "Terms" and
// "Privacy" under the banner (2026-12-20).
const DESKTOP = [
  [1280, 880],
  [1280, 900],
  [1440, 900],
  [1280, 1000],
  [1440, 1027],
  [1920, 1080],
  [1440, 820],
] as const;

for (const [width, height] of DESKTOP)
  test(`at ${width}x${height} the wordmark keeps its foot and no footer link lies under the banner`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a desktop window's sizes; phones run their own below");
    await page.setViewportSize({ width, height });
    const end = await atTheEnd(page, "/about");
    expect(end.padding).toBe(24);
    expect(Math.abs(end.wordmarkGap - end.padding)).toBeLessThan(1);
    expect(end.under).toEqual([]);
  });

// Where the wordmark alone keeps the legal row clear of the banner, as it does
// once the footer reaches its full width and the wordmark its full 249px, the
// row does not move at all (Shivanshu, 2026-12-12: "the row above the wordmark
// still lifts around 4px", when a margin was kept that it did not need). At
// 1440 the wordmark is 241px and the row rises a pixel or two, which it needs.
for (const [width, height] of [
  [1680, 1027],
  [1920, 1080],
] as const)
  test(`at ${width}x${height} the legal row stays where it is without the banner`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a desktop window's sizes");
    await page.setViewportSize({ width, height });
    const fromFoot = () =>
      page.evaluate(() => {
        const footer = document.querySelector("footer")!.getBoundingClientRect();
        // The legal links, the last of the footer's two navs.
        const row = [...document.querySelectorAll("footer nav")].at(-1)!.querySelector("ul")!;
        return footer.bottom - row.getBoundingClientRect().bottom;
      });
    await atTheEnd(page, "/about");
    const withBanner = await fromFoot();
    await withConsentDecided(page);
    await page.reload();
    await expect(page.locator("[data-consent-banner]")).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(Math.abs(withBanner - (await fromFoot()))).toBeLessThan(0.5);
  });

for (const [width, height] of [
  [1280, 880],
  [1440, 900],
  [1280, 1000],
] as const)
  test(`on an Arabic page at ${width}x${height}, with the banner at the other edge, the same holds`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a desktop window's sizes");
    await page.setViewportSize({ width, height });
    const end = await atTheEnd(page, "/ar/about");
    expect(Math.abs(end.wordmarkGap - end.padding)).toBeLessThan(1);
    expect(end.under).toEqual([]);
  });

// The wordmark is the footer's last thing, so if it ends inside the footer
// nothing spills out of its foot onto the page's light ground.
for (const path of ["/about", "/ar/about"])
  test(`with a choice on file the footer fills one screen or holds all of its content, on ${path}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a desktop window's sizes");
    await withConsentDecided(page);
    await page.goto(path);
    for (const [width, height] of [
      [1024, 900],
      [1280, 880],
      [1440, 900],
      [1920, 900],
      [1440, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      const end = await measureTheEnd(page);
      const at = `${width}x${height}`;
      expect(Math.abs(end.wordmarkGap - end.padding), at).toBeLessThan(1);
      expect(end.footerHeight, at).toBeGreaterThanOrEqual(height);
    }
  });

for (const path of ["/about", "/ar/about"])
  test(`on a phone the wordmark keeps its foot, and no footer link lies under the banner or the back-to-top button, on ${path}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the phone's own layout, where the banner spans the screen");
    const end = await atTheEnd(page, path);
    expect(end.padding).toBe(24);
    expect(Math.abs(end.wordmarkGap - end.padding)).toBeLessThan(1);
    expect(end.under).toEqual([]);
  });

// The chat's corner floats over the footer with the banner gone too, so the
// footer keeps room for it then: on a phone the launcher was measured over
// "Cookie preferences", the only way back to the choice once it is made. With
// the chat off (the chat-off projects, playwright.config.ts) the corner holds
// the WhatsApp square, as it does in production.
for (const path of ["/about", "/ar/about"])
  test(`on a phone, with a choice on file, no footer link lies under the chat or the back-to-top button, on ${path}`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(!isMobile, "the phone's own layout, where the chat floats over the footer");
    await withConsentDecided(page);
    await page.goto(path);
    const corner = page.getByRole("complementary", { name: /Talk to our team|تحدث مع فريقنا/ });
    if (testInfo.project.name.startsWith("chat-off")) {
      await expectHydrated(page);
      await expect(corner.getByRole("link", { name: /WhatsApp|واتساب/ })).toBeVisible();
      await expect(corner.getByRole("button")).toHaveCount(0);
    } else {
      await expect(corner.getByRole("button")).toBeVisible();
    }
    const end = await measureTheEnd(page);
    expect(end.padding).toBe(24);
    expect(Math.abs(end.wordmarkGap - end.padding)).toBeLessThan(1);
    expect(end.under).toEqual([]);
  });

// The WhatsApp square in the server's HTML, which is what a phone shows until
// the scripts have run, and with the chat off for good. The banner is in that
// HTML too, shown or not, and the square left room for it either way: it hung
// in the middle of the screen until the scripts took the banner out, and with
// JavaScript off it stayed there (checklist 193).
test.describe("before the scripts have run, on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's own layout");

  const SQUARE = "aside[data-chat] a[href*='wa.me']";

  /** From the square's foot down to the nav bar's head. */
  const aboveTheNav = (page: Page) =>
    page.evaluate((square) => {
      const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return Math.round(top("header[data-site-nav]").top - top(square).bottom);
    }, SQUARE);

  /** Room between them for back-to-top and its gaps, and for no banner. It was
   *  433px. That it is the very place it keeps is the last test here. */
  const CORNER = 80;

  /** The page with every script of ours held back. */
  async function scriptless(page: Page, path: string) {
    await page.route("**/_next/static/**/*.js", () => {});
    await page.goto(path, { waitUntil: "commit" });
    await expect(page.locator(SQUARE)).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-hydrated");
  }

  for (const path of ["/contact", "/ar/about"]) {
    test(`the WhatsApp square is in its corner for a visitor who has answered, on ${path}`, async ({
      page,
    }) => {
      await withConsentDecided(page);
      await scriptless(page, path);
      await expect(page.locator("[data-consent-banner]")).toBeHidden();
      expect(await aboveTheNav(page)).toBeLessThan(CORNER);
    });

    test(`and clear of the banner's place for one about to be asked, on ${path}`, async ({
      page,
    }) => {
      await scriptless(page, path);
      const gap = await page.evaluate((square) => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        return box("[data-consent-banner]").top - box(square).bottom;
      }, SQUARE);
      // Back-to-top goes between the two.
      expect(gap).toBeGreaterThan(40);
    });
  }

  test.describe("with JavaScript off", () => {
    test.use({ javaScriptEnabled: false });

    test("the WhatsApp square is in its corner", async ({ page }) => {
      await page.goto("/contact");
      await expect(page.locator("[data-consent-banner]")).toBeHidden();
      const square = (await page.locator(SQUARE).boundingBox())!;
      const nav = (await page.locator("header[data-site-nav]").boundingBox())!;
      expect(nav.y - square.y - square.height).toBeLessThan(CORNER);
    });
  });
});

test("with a choice on file, the WhatsApp square stays where it was before the scripts ran", async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("chat-off"), "the chat takes its place");
  await withConsentDecided(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/contact", { waitUntil: "commit" });
  const square = page.locator("aside[data-chat] a[href*='wa.me']");
  await expect(square).toBeVisible();
  const before = await square.boundingBox();
  release();
  await expectHydrated(page);
  await expect(page.locator("[data-consent-banner]")).toHaveCount(0);
  expect(await square.boundingBox()).toEqual(before);
});
