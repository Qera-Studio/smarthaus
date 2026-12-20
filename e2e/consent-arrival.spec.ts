import {
  BANNER_DELAY_MS,
  BANNER_FADE_MS,
  BANNER_GUARD_MS,
  CONSENT_COOKIE,
} from "../src/lib/consent";
import { bannerHere, expectAccessible, expectHydrated } from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The cookie banner's arrival (Shivanshu, 2026-12-20: "after 2-3s of landing on
 * the website"). It is laid out from the first paint, unseen and inert, then
 * fades in. What is held here is what a late banner can get wrong: it must not
 * become the page's largest paint, sit over whatever the keyboard is on, or
 * take a press or a key meant for the page under it.
 *
 * ConsentShell.arrival.test.tsx has the timers; this has the browser.
 */

const banner = (page: Page) => page.locator("[data-consent-banner]");
const choice = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === CONSENT_COOKIE);

/**
 * The banner's own two timers, kept back so that what is asserted of each step
 * is asserted during it, however slow the machine: the first lets it fade in,
 * the second lets it take presses. Every other timer on the page runs.
 */
async function holdBack(page: Page) {
  await page.addInitScript(
    (own) => {
      const real = window.setTimeout;
      const held: (() => void)[] = [];
      Object.assign(window, { __next: () => held.shift()!() });
      window.setTimeout = ((run: () => void, ms?: number, ...rest: unknown[]) =>
        own.includes(ms!) ? held.push(run) : real(run, ms, ...rest)) as typeof window.setTimeout;
    },
    [BANNER_DELAY_MS, BANNER_DELAY_MS + BANNER_FADE_MS + BANNER_GUARD_MS],
  );
}
const next = (page: Page) =>
  page.evaluate(() => (window as unknown as { __next: () => void }).__next());

async function letIn(page: Page) {
  await next(page);
  await next(page);
  await bannerHere(page);
  await expect(banner(page)).toHaveCSS("opacity", "1");
}

/** Still waiting: there, unseen, and out of reach. */
async function expectWaiting(page: Page) {
  await expect(banner(page)).toHaveAttribute("data-waiting", /.*/);
  await expect(banner(page)).toHaveCSS("opacity", "0");
  await expect(banner(page)).toHaveAttribute("inert", "");
}

test("comes in on its own, no sooner than the delay after the page is live", async ({ page }) => {
  await page.addInitScript(() => {
    const at: Record<string, number> = {};
    Object.assign(window, { __at: at });
    new MutationObserver((records) => {
      for (const { attributeName, target } of records) {
        // When each comes off the banner for good. inert also goes on, at boot.
        if (attributeName === "data-consent-ready") at[attributeName] ??= performance.now();
        else if ((target as Element).matches(`[data-consent-banner]:not([${attributeName}])`))
          at[attributeName!] = performance.now();
      }
    }).observe(document, {
      subtree: true,
      attributeFilter: ["data-consent-ready", "data-waiting", "inert"],
    });
  });
  await page.goto("/contact");
  await bannerHere(page);
  await expect(banner(page)).toHaveCSS("opacity", "1");
  const at = await page.evaluate(
    () => (window as unknown as { __at: Record<string, number> }).__at,
  );
  // Live, then seen, then pressable, with time between the last two to see it.
  expect(at["data-waiting"]! - at["data-consent-ready"]!).toBeGreaterThan(BANNER_DELAY_MS - 100);
  expect(at["inert"]! - at["data-waiting"]!).toBeGreaterThan(BANNER_GUARD_MS);
});

// Chromium's measure, which is Google's. Safari's counts an element from the
// paint that shows it, so there the banner is a first visit's largest on
// /contact, whose own words are few. Nothing loads in that time.
test("is never the page's largest paint", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Safari counts a late arrival as a paint of its own");
  await page.goto("/contact");
  await bannerHere(page);
  const largest = await page.evaluate(
    () =>
      new Promise<{ words: string; banner: boolean }[]>((done) => {
        new PerformanceObserver((list) =>
          done(
            (list.getEntries() as (PerformanceEntry & { element: Element | null })[]).map(
              ({ element }) => ({
                words: element?.textContent?.slice(0, 40) ?? "",
                banner: !!element?.closest("[data-consent-banner]"),
              }),
            ),
          ),
        ).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(largest.length).toBeGreaterThan(0);
  expect(largest.filter((paint) => paint.banner)).toEqual([]);
});

test("an Escape before it shows does nothing to it", async ({ page }) => {
  await holdBack(page);
  await page.goto("/contact");
  await expectHydrated(page);
  await page.keyboard.press("Escape");
  await expectWaiting(page);
  await letIn(page);
  expect(await choice(page)).toBeUndefined();
});

test("a press where Accept is does nothing until the banner has been up a moment", async ({
  page,
}) => {
  await holdBack(page);
  await page.goto("/contact");
  await expectHydrated(page);
  const accept = page.getByRole("button", { name: "Accept analytics" });
  const at = (await accept.boundingBox())!;
  const press = () => page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);

  await press();
  await expectWaiting(page);
  expect(await choice(page)).toBeUndefined();

  // Faded in, when a tap already on its way to the page would land on it.
  await next(page);
  await expect(banner(page)).toHaveCSS("opacity", "1");
  await press();
  await expect(banner(page)).toHaveAttribute("inert", "");
  expect(await choice(page)).toBeUndefined();

  await next(page);
  await bannerHere(page);
  await accept.click();
  await expect(banner(page)).toHaveCount(0);
  expect(await choice(page)).toBeDefined();
});

test("no stop of the Tab key is under it, while it waits or once it is in", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName === "webkit" || isMobile,
    "Tab reaches links only in Chromium, on a desktop",
  );
  await holdBack(page);
  await page.goto("/contact");
  await expectHydrated(page);
  // By their boxes: the banner is inert while it waits, so the page cannot be
  // asked what is on top.
  const under = () =>
    page.evaluate(() => {
      const card = document.querySelector("[data-consent-banner]")!.getBoundingClientRect();
      const el = document.activeElement!;
      if (el === document.body || el.closest("[data-consent-banner]")) return null;
      const r = el.getBoundingClientRect();
      const hidden =
        r.left >= card.left &&
        r.right <= card.right &&
        r.top >= card.top &&
        r.bottom <= card.bottom;
      return hidden ? (el.textContent || el.getAttribute("aria-label") || el.tagName).trim() : null;
    });
  const covered: string[] = [];
  for (let stop = 0; stop < 60; stop += 1) {
    if (stop === 30) {
      await expectWaiting(page);
      await letIn(page);
    }
    await page.keyboard.press("Tab");
    const name = await under();
    if (name) covered.push(name);
  }
  expect(covered).toEqual([]);
});

test("the footer's link opens the preferences without waiting for it", async ({ page }) => {
  await holdBack(page);
  await page.goto("/terms");
  await expectHydrated(page);
  await expectWaiting(page);
  await page
    .locator("footer")
    .getByRole("link", { name: /cookie preferences/i })
    .click();
  await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();
  await expect(banner(page)).toHaveCSS("opacity", "1");
  await expect(banner(page)).not.toHaveAttribute("inert", /.*/);
  // Looking is not deciding, and the way back is the banner, which is in now.
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Decline", exact: true })).toBeVisible();
  await expect(banner(page)).toHaveCSS("opacity", "1");
  expect(await choice(page)).toBeUndefined();
});

test("passes axe while it waits, and once it is in", async ({ page }) => {
  await holdBack(page);
  await page.goto("/contact");
  await expectHydrated(page);
  await expectAccessible(page);
  await expectWaiting(page);
  await letIn(page);
  await expectAccessible(page);
});
