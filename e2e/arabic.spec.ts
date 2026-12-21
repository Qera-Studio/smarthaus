import { expect, test, type Page } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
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
    await page.goto("/ar/packages");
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

  test("the hardware's picture stands at the list's left from lg", async ({ page, isMobile }) => {
    test.skip(isMobile, "below lg the picture is inside its row");
    await page.goto("/ar");
    const row = page.locator("section:has(#hardware) details[open]");
    const name = (await row.locator("h3").boundingBox())!;
    const picture = (await row.locator("img").boundingBox())!;
    expect(picture.x + picture.width).toBeLessThan(name.x);
    // Its words start at the right, under their line.
    const line = (await row.boundingBox())!;
    expect(Math.abs(name.x + name.width - (line.x + line.width))).toBeLessThan(1);
  });
});

test.describe("the strip in Arabic", () => {
  const strip = (page: Page) => page.locator("[data-hero-strip]");
  const cards = (page: Page) => strip(page).locator("ul:not([data-copy]) > li");

  test("runs left to right as in English, each card's words right to left", async ({ page }) => {
    await page.goto("/ar");
    // The loop moves two copies left by half: laid right to left it would open
    // a gap at the seam. Pictures have no reading order; words do.
    await expect(strip(page).locator("> div").first()).toHaveCSS("direction", "ltr");
    await expect(cards(page).first()).toHaveCSS("direction", "rtl");
    const [first, second] = await cards(page).evaluateAll((all) =>
      all.slice(0, 2).map((li) => li.getBoundingClientRect().x),
    );
    expect(second!).toBeGreaterThan(first!);
  });

  test("pauses from its own button, named in Arabic", async ({ page }) => {
    await page.goto("/ar");
    await expectHydrated(page);
    const pause = page.getByRole("button", { name: t.pauseImages });
    await pause.scrollIntoViewIfNeeded();
    await pause.click();
    await expect(strip(page)).toHaveAttribute("data-paused", /.*/);
  });
});

test.describe("the phone menu in Arabic", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone menu");

  const header = (page: Page) => page.locator("header");
  const back = (page: Page) => page.getByRole("button", { name: t.back });
  const sub = (page: Page) => back(page).locator("..");
  const picture = (page: Page) => sub(page).locator("[data-solutions-media]");
  const shown = (page: Page) =>
    sub(page)
      .locator("ul a")
      .evaluateAll((all) => all.findIndex((a) => a.hasAttribute("data-shown")));

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/ar");
    await expectHydrated(page);
    await page.getByRole("button", { name: t.nav.openMenu }).click();
    await expect(page.getByRole("button", { name: t.nav.closeMenu })).toBeVisible();
    // A tap, as a finger: a click's mouse would hover a solution into view.
    await header(page).locator("[data-menu-zone] > button").tap();
    await expect(header(page)).toHaveAttribute("data-sub", "true");
    await expect(sub(page)).toHaveCSS("opacity", "1");
  });

  test("Back sits on the panel's right edge, where Arabic starts, its chevron turned to it", async ({
    page,
  }) => {
    const button = (await back(page).boundingBox())!;
    const chevron = (await back(page).locator("svg").boundingBox())!;
    const inner = (await sub(page).boundingBox())!;
    expect(Math.abs(button.x + button.width - (inner.x + inner.width))).toBeLessThan(1);
    expect(Math.abs(chevron.x + chevron.width - (button.x + button.width))).toBeLessThan(1);
    await expect(back(page).locator("svg")).toHaveCSS("scale", "-1 1");
    await expectAccessible(page);
  });

  test("a swipe from left to right brings the next solution, the way Arabic reads", async ({
    page,
  }) => {
    const pic = (await picture(page).boundingBox())!;
    const y = pic.y + pic.height / 2;
    const swipe = async (from: number, to: number) => {
      for (const [type, clientX] of [
        ["pointerdown", from],
        ["pointerup", to],
      ] as const) {
        await picture(page).dispatchEvent(type, {
          pointerType: "touch",
          clientX,
          clientY: y,
          isPrimary: true,
        });
      }
    };
    expect(await shown(page)).toBe(0);
    await swipe(pic.x + 20, pic.x + pic.width - 20);
    expect(await shown(page)).toBe(1);
    await swipe(pic.x + pic.width - 20, pic.x + 20);
    await swipe(pic.x + pic.width - 20, pic.x + 20);
    expect(await shown(page)).toBe(7);
    await expect(page).toHaveURL(/\/ar$/);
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
