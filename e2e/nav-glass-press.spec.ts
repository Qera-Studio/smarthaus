import { test, expect } from "./fixtures";
import { withConsentDecided } from "./checks";

/**
 * What takes a press on the stuck bar, from lg. The capsule does, between its
 * links too, so a press there never reaches the page behind the glass. What
 * does not: the glass reaching down over the Solutions menu while it folds
 * back after the menu closes, about half a second. Until 2026-12-12 the glass
 * took presses all the way down, and for that half second a column under the
 * capsule, 370px deep, swallowed clicks and covered every link in it from a
 * keyboard's focus (found by e2e/focus-visible.spec.ts, traced by the Design
 * session). The grain, cut to the capsule and never reaching, takes them now.
 */

test.skip(({ isMobile }) => Boolean(isMobile), "the capsule is a desktop-only behaviour");
test.use({ viewport: { width: 1280, height: 720 } });

test("the folding glass lets a press through, and the capsule between its links does not", async ({
  page,
}) => {
  await withConsentDecided(page);
  await page.goto("/about");
  const header = page.locator("[data-site-nav]");
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(header).toHaveAttribute("data-stuck", "true");

  // Open by focus, and let it open fully.
  await header.getByRole("button", { name: "Solutions" }).focus();
  await expect(header).toHaveAttribute("data-menu", /.+/);
  await expect
    .poll(() =>
      header.evaluate((nav) => getComputedStyle(nav, "::after").getPropertyValue("--nav-reach")),
    )
    .toBe("1");

  // Close by moving focus out, and hit-test two frames later, while the glass
  // is still folding: in the same evaluate, so no round trip lets it finish.
  const hits = await page.evaluate(async () => {
    const nav = document.querySelector<HTMLElement>("[data-site-nav]")!;
    document.querySelector<HTMLElement>("main a, main button")!.focus({ preventScroll: true });
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const frames = [...nav.querySelectorAll("[data-nav-frame]")].map((f) =>
      f.getBoundingClientRect(),
    );
    const left = Math.min(...frames.map((f) => f.left));
    const right = Math.max(...frames.map((f) => f.right));
    const top = Math.min(...frames.map((f) => f.top));
    const bottom = Math.max(...frames.map((f) => f.bottom));
    const onNav = (x: number, y: number) => nav.contains(document.elementFromPoint(x, y));
    const below: number[] = [];
    for (let y = bottom + 10; y < bottom + 360; y += 10)
      for (const x of [left + 40, (left + right) / 2, right - 40]) if (onNav(x, y)) below.push(y);
    // The capsule itself, across its middle: somewhere between the links a
    // press must land on the bar, not a link, and not the page.
    let between = 0;
    for (let x = left + 2; x < right - 2; x += 4) {
      const hit = document.elementFromPoint(x, (top + bottom) / 2);
      if (hit === nav) between += 1;
    }
    return {
      menuOpen: nav.hasAttribute("data-menu"),
      reach: getComputedStyle(nav, "::after").getPropertyValue("--nav-reach"),
      below,
      between,
    };
  });

  expect(hits.menuOpen).toBe(false);
  // Still folding when measured, or the test proves nothing.
  expect(Number(hits.reach)).toBeGreaterThan(0.5);
  expect(hits.below).toEqual([]);
  expect(hits.between).toBeGreaterThan(0);
});
