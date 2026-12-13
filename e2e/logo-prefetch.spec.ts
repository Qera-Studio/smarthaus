import { test, expect } from "./fixtures";
import { expectHydrated } from "./checks";

/**
 * The logo links home on every page, and Next fetched the homepage ahead
 * whenever it was on screen, with the first screen's files that page
 * preloads: its glass ground at high priority, on every page that never shows
 * it. The logo does not prefetch (2026-12-12, Shivanshu). `/hero/glass/` is
 * HomeHero.tsx's GROUND, by path, since a spec cannot import the component.
 */
for (const route of ["/contact", "/ar/about"]) {
  test(`${route} never fetches the homepage's glass ground`, async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => asked.push(decodeURIComponent(request.url())));
    await page.goto(route);
    await expectHydrated(page);
    // Next prefetches what is on screen once the page is idle.
    await page.waitForLoadState("networkidle");
    expect(asked.filter((url) => url.includes("/hero/glass/"))).toEqual([]);
  });
}
