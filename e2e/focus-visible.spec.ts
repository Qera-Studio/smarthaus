import { test, expect, type Page } from "./fixtures";
import { bannerHere, expectHydrated, withConsentDecided } from "./checks";

/**
 * Focus is never hidden behind a fixed or sticky bar (WCAG 2.4.11 Focus Not
 * Obscured, Accessibility System §5). Walk a page with Tab and with Shift+Tab
 * and, at every stop, hit-test the focused element: at its centre and four
 * inset points, is it the thing on top? 2.4.11 (AA) fails only when none of
 * them is: the element is entirely hidden. Partly hidden is 2.4.12 (AAA), not
 * adopted, and not asserted.
 *
 * Both ways, because each finds its own faults: forwards a control comes in at
 * the screen's foot, backwards at its head, under whatever is stuck there. The
 * comparison table's heading row hid controls on an ordinary desktop, and only
 * backwards (checklist 189).
 */

async function focusReport(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "end" as const;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const inset = 2;
    const points = [
      [(r.left + r.right) / 2, (r.top + r.bottom) / 2],
      [r.left + inset, r.top + inset],
      [r.right - inset, r.top + inset],
      [r.left + inset, r.bottom - inset],
      [r.right - inset, r.bottom - inset],
    ].filter(([x, y]) => x! >= 0 && y! >= 0 && x! < innerWidth && y! < innerHeight);
    const visible = points.filter(([x, y]) => {
      const top = document.elementFromPoint(x!, y!);
      return top !== null && (top === el || el.contains(top) || top.contains(el));
    }).length;
    return {
      label: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
      onScreen: points.length > 0,
      visible,
    };
  });
}

/** Every control the key reaches from here to the page's end, and each one that
 *  could not be seen when focus came to it. */
async function walk(page: Page, key: "Tab" | "Shift+Tab") {
  const problems: string[] = [];
  let checked = 0;
  for (let stop = 0; stop < 160; stop += 1) {
    await page.keyboard.press(key);
    let report = await focusReport(page);
    if (report === "end") break;
    if (!report) continue;
    checked += 1;
    if (report.visible > 0) continue;
    // A second look: the chat and the nav fade as the page scrolls under them.
    await page.waitForTimeout(300);
    report = await focusReport(page);
    if (report === "end" || !report || report.visible > 0) continue;
    problems.push(`${report.label} is ${report.onScreen ? "entirely hidden" : "off screen"}`);
  }
  return { checked, problems };
}

/**
 * Chromium only. Playwright's WebKit, in phone emulation, does not reliably
 * scroll a Tab-focused element into view at all (measured 2026-09-27: the
 * message field left at y=700 in a 681px viewport, with no banner and no bar
 * in the way), so a failure there cannot be told apart from the emulator.
 * Whether real Safari with a keyboard behaves is a manual check: done on real
 * devices before launch (Shivanshu, 2026-11-20), and again in 2.1.0's
 * responsiveness sweep (docs/updates/2.1.0.md).
 */
test.skip(
  ({ browserName }) => browserName === "webkit",
  "WebKit emulation does not scroll Tab focus into view; checked by hand on a real iPhone",
);

for (const route of ["/privacy", "/contact", "/faq", "/", "/packages", "/ar/packages"])
  for (const key of ["Tab", "Shift+Tab"] as const)
    test(`no ${key} stop on ${route} is entirely hidden`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto(route);
      await expectHydrated(page);
      await bannerHere(page);
      const { checked, problems } = await walk(page, key);
      expect(problems).toEqual([]);
      expect(checked, `${key} stops checked`).toBeGreaterThan(30);
    });

// The comparison table's heading row sticks to the screen's head, over the
// controls of the rows below it. Backwards from the footer, the way a control
// comes in under it: on a desktop and a phone with nothing else in the way, and
// on a short screen, where the row does not stick at all.
test.describe("the comparison table's heading row", () => {
  test.skip(({ isMobile }) => isMobile, "sets its own screens, once");

  for (const route of ["/packages", "/ar/packages"])
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [1280, 400],
      [844, 390],
      [402, 874],
      [402, 700],
    ] as const)
      test(`hides no control on ${route} at ${width} by ${height}`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width, height });
        await withConsentDecided(page);
        await page.goto(route);
        await expectHydrated(page);
        await page.locator("footer a").first().focus();
        const { checked, problems } = await walk(page, "Shift+Tab");
        expect(problems).toEqual([]);
        expect(checked, "stops checked").toBeGreaterThan(30);
      });

  test("sticks on a screen with room for it, and stays in its place on a short one", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await page.goto("/packages");
    await expectHydrated(page);
    const table = page.locator("[data-pricing-comparison] h2 + div");
    for (const [height, stuck] of [
      [900, true],
      [512, true],
      [511, false],
      [390, false],
    ] as const) {
      await page.setViewportSize({ width: 1280, height });
      const { top, position } = await table.evaluate((el) => {
        window.scrollTo({
          top: el.getBoundingClientRect().top + scrollY + 800,
          behavior: "instant",
        });
        const head = el.firstElementChild!;
        return {
          top: head.getBoundingClientRect().top,
          position: getComputedStyle(head).position,
        };
      });
      expect(position, `at ${height}px tall`).toBe(stuck ? "sticky" : "static");
      if (stuck) expect(top, `at ${height}px tall`).toBe(0);
      else expect(top, `at ${height}px tall`).toBeLessThan(-400);
    }
  });
});
