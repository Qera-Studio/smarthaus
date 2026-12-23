import { test, expect } from "./fixtures";
import { expectAccessible, expectNoEmDash } from "./checks";

/**
 * The routes not built yet (Shivanshu, 2026-12-12: maybe in a few months).
 * Nothing on the site links to them, and they keep plain type where the
 * particle text was; an old or typed address still answers, noindex, with a
 * way home.
 */
const PLACEHOLDER_ROUTES = ["/solutions", "/designers", "/developers"] as const;

for (const route of PLACEHOLDER_ROUTES) {
  test.describe(route, () => {
    test("responds 200, not 404", async ({ page }) => {
      // An old link or bookmark (2.0.0's nav had Solutions) still lands.
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
    });

    test("has exactly one h1, announced as Coming soon", async ({ page }) => {
      await page.goto(route);
      const h1 = page.locator("h1");
      await expect(h1).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1, name: "Coming soon" })).toBeAttached();
    });

    test("passes axe accessibility checks", async ({ page }) => {
      await page.goto(route);
      await expectAccessible(page);
    });

    test("is noindex while it is a placeholder", async ({ page }) => {
      await page.goto(route);
      // An indexed empty route is a thin-content signal and competes with the
      // real page once it ships.
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    });

    test("carries a page-specific blurb and a home CTA", async ({ page }) => {
      await page.goto(route);
      const blurb = page.locator("main p").first();
      await expect(blurb).toBeVisible();
      // Specific, not vague: a shared placeholder line would make every route
      // read identically, which CLAUDE.md's voice rules rule out.
      expect((await blurb.innerText()).length).toBeGreaterThan(40);
      await expect(page.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    });

    test("no em dashes in the visible copy", async ({ page }) => {
      // Same house rule the legal pages assert.
      await page.goto(route);
      await expectNoEmDash(page.locator("main"));
    });

    test("sets its heading in plain type, with no particle canvas", async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("canvas")).toHaveCount(0);
    });

    test("the heading fits the viewport and clears the copy", async ({ page }) => {
      await page.goto(route);

      // The particle lockup once overflowed a phone, broke mid-word into
      // "Comin / g" and painted over the blurb. Plain type must not either.
      const metrics = await page.evaluate(() => {
        const h1 = document.querySelector("h1")!;
        const blurb = document.querySelector("main p")!;
        const hb = h1.getBoundingClientRect();
        const pb = blurb.getBoundingClientRect();
        return {
          overflowsX: document.documentElement.scrollWidth > window.innerWidth + 1,
          overlapsCopy: hb.bottom > pb.top + 2,
          withinViewport: hb.right <= window.innerWidth + 1 && hb.left >= -1,
        };
      });

      expect(metrics.overflowsX).toBe(false);
      expect(metrics.overlapsCopy).toBe(false);
      expect(metrics.withinViewport).toBe(true);
    });
  });
}

test("every nav and footer link resolves", async ({ page }) => {
  // Guards the registry against drift: add a link without a page or a
  // placeholder and this fails rather than shipping a dead end.
  await page.goto("/");
  const hrefs = await page
    .locator('a[href^="/"]')
    .evaluateAll((els) =>
      els
        .map((el) => (el as HTMLAnchorElement).getAttribute("href") ?? "")
        .filter((href) => href.startsWith("/") && !href.startsWith("//")),
    );

  const unique = [...new Set(hrefs.map((h) => h.split("#")[0]!))].filter(Boolean);
  for (const href of unique) {
    const response = await page.request.get(href);
    expect(response.status(), `${href} should not dead-end`).toBeLessThan(400);
  }
});

test("no page links to a coming-soon page", async ({ page }) => {
  // Shivanshu, 2026-12-12: out of every menu. The homepage carries the nav,
  // the strip, the hardware and the footer; a solution page the menu's twin.
  for (const path of ["/", "/solutions/lighting", "/ar"]) {
    await page.goto(path);
    const hrefs = await page
      .locator("a[href]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")!.split(/[?#]/)[0]));
    for (const route of PLACEHOLDER_ROUTES) {
      expect(hrefs, path).not.toContain(route);
      expect(hrefs, path).not.toContain(`/ar${route}`);
    }
  }
});
