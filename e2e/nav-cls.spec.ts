import { expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The desktop bar shrinks into its capsule without shifting anything
 * (Nav.module.scss, "The shrink, without layout"). Until 2026-12-12 the shrink
 * animated the bar's width and margins, so the logo and the button took a new
 * place in layout on every frame: Clarity measured the site's CLS at 0.39, and
 * three trips past the top of /about scored 0.148 at 1280px and 0.157 at
 * 1440px here, against the project's 0.05 (CLAUDE.md). Now the bar's box holds
 * still and the shrink is drawn, by transforms and clips.
 *
 * Layout-shift entries are Chromium's alone, and below lg the bar never
 * shrinks, so this runs on Desktop Chrome only.
 */

test.skip(
  ({ isMobile, browserName }) => Boolean(isMobile) || browserName !== "chromium",
  "layout shifts are measured by Chromium, and the capsule is the desktop's",
);

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await withConsentDecided(page);
  await page.goto(path);
  await expectHydrated(page);
  // The capsule is built from widths NavShell measures; until then the bar is
  // the server's, and a trip past the top would measure that.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.querySelector("header")!.style.getPropertyValue("--nav-links-row"),
      ),
    )
    .not.toBe("");
}

for (const [path, width] of [
  ["/about", 1280],
  ["/about", 1440],
  // Right to left the halves of the frame swap their cuts.
  ["/ar/about", 1440],
] as const) {
  test(`three trips past the top of ${path} at ${width}px shift nothing`, async ({ page }) => {
    await open(page, path, width);
    const { worst, sources } = await page.evaluate(async () => {
      type Shift = PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources: { node: Node | null }[];
      };
      const entries: Shift[] = [];
      new PerformanceObserver((list) => entries.push(...(list.getEntries() as Shift[]))).observe({
        type: "layout-shift",
      });
      const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      // Past the top and back, each time once the bar has settled. A script's
      // scroll is not input, so every shift it causes counts.
      for (let trip = 0; trip < 3; trip++) {
        window.scrollTo(0, 400);
        await wait(900);
        window.scrollTo(0, 0);
        await wait(900);
      }
      await wait(200);
      // The worst session window, as CLS is scored: a gap over a second or a
      // span over five starts a new one.
      let worst = 0;
      let current = 0;
      let first = 0;
      let last = 0;
      for (const entry of entries.filter((e) => !e.hadRecentInput)) {
        if (current && (entry.startTime - last > 1000 || entry.startTime - first > 5000)) {
          current = 0;
        }
        if (!current) first = entry.startTime;
        current += entry.value;
        last = entry.startTime;
        worst = Math.max(worst, current);
      }
      // What moved, so a failure names it.
      const sources = entries.flatMap((entry) =>
        entry.sources.map((source) => {
          const el = source.node instanceof Element ? source.node : source.node?.parentElement;
          return `${el?.tagName.toLowerCase()}.${el?.className}`;
        }),
      );
      return { worst, sources: [...new Set(sources)].join(", ") };
    });
    expect(worst, `layout shifted: ${sources}`).toBeLessThan(0.05);
  });
}

test("on the shrunk bar a press outside the capsule reaches the page", async ({ page }) => {
  await open(page, "/about", 1440);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(page.locator("header")).toHaveAttribute("data-stuck", "true");
  // The capsule has finished drawing in once its start half stops moving.
  await expect
    .poll(async () => {
      const a = await page.locator('[data-nav-frame="start"]').boundingBox();
      await page.waitForTimeout(100);
      const b = await page.locator('[data-nav-frame="start"]').boundingBox();
      return Math.abs(a!.x - b!.x);
    })
    .toBe(0);
  const hits = await page.evaluate(() => {
    const header = document.querySelector("header")!;
    const bar = header.getBoundingClientRect();
    const start = header.querySelector('[data-nav-frame="start"]')!.getBoundingClientRect();
    const y = bar.top + bar.height / 2;
    const at = (x: number) => header.contains(document.elementFromPoint(x, y));
    return {
      // Inside the bar's box, but left of the capsule: the bar used to end
      // here, and the box that now reaches here must not catch the press.
      outside: at(bar.left + 4),
      // Inside the capsule, between the mark and the links: the glass.
      inside: at(start.left + 60),
    };
  });
  expect(hits).toEqual({ outside: false, inside: true });
});
