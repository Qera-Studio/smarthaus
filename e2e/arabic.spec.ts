import { expect, test, type Page } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";
import { ROUTES } from "./routes";
import { ui } from "../src/content/ui";

/**
 * Every page in Arabic (2.1.0), on all three devices: the same page at /ar,
 * from the same documents, right to left. What the English specs hold for
 * each page is held here for its twin, and what only Arabic can get wrong is
 * checked on its own: a direction left over, a link back into English, an
 * alternate that names the wrong page.
 *
 * The 404 for an address no page answers is in both languages at once, so it
 * is not here: e2e/not-found.spec.ts reads it.
 */

const t = ui("ar");
const PAGES = ROUTES.filter((path) => path !== "/this-page-does-not-exist");
const arabic = (path: string) => (path === "/" ? "/ar" : `/ar${path}`);

for (const path of PAGES) {
  const ar = arabic(path);

  test.describe(ar, () => {
    test("is Arabic, right to left, with one h1", async ({ page }) => {
      const response = await page.goto(ar);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", "ar");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("h1")).toHaveCount(1);
    });

    test("names itself and its English twin as alternates", async ({ page }) => {
      await page.goto(ar);
      // The path each alternate names; the origin is the deployment's.
      const named = (lang: string) =>
        page
          .locator(`head link[rel="alternate"][hreflang="${lang}"]`)
          .evaluateAll((links) => links.map((l) => new URL(l.getAttribute("href")!).pathname));
      expect(await named("ar")).toEqual([ar]);
      expect(await named("en")).toEqual([path]);
      expect(await named("x-default")).toEqual([path]);
    });

    test("offers the English page, which offers this one back", async ({ page }) => {
      await page.goto(ar);
      const english = page.locator('a[hreflang="en"]').first();
      await expect(english).toHaveAttribute("href", path);
      await expect(english).toHaveAttribute("lang", "en");
      await page.goto(path);
      await expect(page.locator('a[hreflang="ar"]').first()).toHaveAttribute("href", ar);
    });

    test("passes axe", async ({ page }) => {
      await page.goto(ar);
      await expectAccessible(page);
    });

    test("has nothing sideways and no em dash", async ({ page }) => {
      await page.goto(ar);
      await expectNoHorizontalOverflow(page);
      await expectNoEmDash(page.locator("body"));
    });
  });
}

test.describe("what has a direction, in Arabic", () => {
  test("the nav starts at the right: the logo is on the right of the menu", async ({ page }) => {
    await page.goto("/ar/pricing");
    const logo = (await page.getByRole("link", { name: t.logoHome }).first().boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(logo.x + logo.width / 2).toBeGreaterThan(width / 2);
  });

  test("a page's links stay in Arabic", async ({ page }) => {
    await page.goto("/ar/about");
    const hrefs = await page
      .locator("main a[href^='/']:not([hreflang])")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
    const pages = hrefs.filter((href) => !/\.[a-z0-9]+$/i.test(href.split(/[?#]/)[0]!));
    expect(pages.length).toBeGreaterThan(0);
    for (const href of pages) expect(href).toMatch(/^\/ar(\/|$|[?#])/);
  });

  test("the hardware carousel's left arrow key goes to the next component", async ({ page }) => {
    await page.goto("/ar");
    await expectHydrated(page);
    const tabs = page.getByRole("tablist", { name: t.hardware.tabs }).getByRole("tab");
    await tabs.first().focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.first()).toBeFocused();
  });
});

test.describe("the contact bar in Arabic, below md", () => {
  const bar = (page: Page) => page.getByRole("complementary", { name: t.contactBar });
  const viewport = (page: Page) => bar(page).getByRole("list").locator("..");
  /** The item in view; scrollLeft runs from 0 down to negative right to left. */
  const shown = (page: Page) =>
    viewport(page).evaluate((el) => Math.round(Math.abs(el.scrollLeft) / el.clientWidth));

  test.beforeEach(async ({ page }) => {
    await page.goto("/ar");
    test.skip((page.viewportSize()?.width ?? 0) >= 768, "wide screens show every item");
    await expectHydrated(page);
  });

  test("next moves the row the way Arabic reads, and wraps", async ({ page }) => {
    const next = page.getByRole("button", { name: t.nextContact });
    for (const expected of [1, 2, 0]) {
      await next.click();
      await expect.poll(() => shown(page)).toBe(expected);
    }
    await next.click();
    await expect.poll(() => viewport(page).evaluate((el) => el.scrollLeft)).toBeLessThan(0);
  });

  test("previous wraps from the first to the last", async ({ page }) => {
    await page.getByRole("button", { name: t.previousContact }).click();
    await expect.poll(() => shown(page)).toBe(2);
  });

  test("its next arrow points left", async ({ page }) => {
    const next = (await page.getByRole("button", { name: t.nextContact }).boundingBox())!;
    const previous = (await page.getByRole("button", { name: t.previousContact }).boundingBox())!;
    expect(next.x).toBeLessThan(previous.x);
  });
});
