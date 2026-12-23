import { test, expect, type Page } from "./fixtures";

/**
 * The nav hides once the footer, which has the same links, owns the screen. On every
 * device: the two bands hide the bar by different means (sticky at the top, fixed at
 * the bottom). On /terms, which is long enough to scroll.
 */
/** Fraction of the VIEWPORT the footer currently covers. */
function footerCoverage(page: Page) {
  return page.evaluate(() => {
    const r = document.querySelector("footer")!.getBoundingClientRect();
    const visible = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
    return visible / window.innerHeight;
  });
}

/**
 * Scroll and let the IntersectionObserver deliver: its callback is queued, a race on the
 * short-viewport devices. Two frames settle an observer with no root margin.
 */
async function scrollAndSettle(page: Page, to: "top" | "bottom") {
  await page.evaluate((where) => {
    window.scrollTo(0, where === "bottom" ? document.body.scrollHeight : 0);
  }, to);
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
}

/** The nav bar, by role: the legal pages have a <header> of their own. */
const bar = (page: Page) => page.getByRole("banner");
const hiddenBar = (page: Page) => page.locator("header[data-at-footer]");

test("the bar is visible at the top of a long page", async ({ page }) => {
  await page.goto("/terms");
  expect(await footerCoverage(page)).toBeLessThan(0.7);
  await expect(hiddenBar(page)).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test("the bar hides once the footer owns the screen", async ({ page }) => {
  await page.goto("/terms");
  await scrollAndSettle(page, "bottom");

  await expect(hiddenBar(page)).toHaveCount(1);
  expect(await footerCoverage(page)).toBeGreaterThanOrEqual(0.7);
  // Faded and out of the tab order. Through hiddenBar, not bar(): `inert` takes the
  // banner role away, and a role-based assertion would pass for the wrong reason.
  await expect(hiddenBar(page)).toHaveAttribute("inert", "");
  await expect(hiddenBar(page)).not.toBeVisible();
  await expect(bar(page)).toHaveCount(0);
});

test("the bar comes back on the way up", async ({ page }) => {
  await page.goto("/terms");
  await scrollAndSettle(page, "bottom");
  await expect(hiddenBar(page)).toHaveCount(1);

  await scrollAndSettle(page, "top");
  await expect(hiddenBar(page)).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
  await expect(bar(page)).not.toHaveAttribute("inert", "");
});

test("an open menu does not survive the bar hiding", async ({ page, isMobile }) => {
  // The toggle only exists below lg.
  if (!isMobile) test.skip();

  await page.goto("/terms");
  await page.getByRole("button", { name: /open menu/i }).click();
  await expect(page.locator("header[data-open]")).toHaveCount(1);

  await scrollAndSettle(page, "bottom");
  await expect(hiddenBar(page)).toHaveCount(1);
  // Otherwise the panel would be stranded off-screen, still "open", and would
  // reappear mid-expansion on the way back up.
  await expect(page.locator("header[data-open]")).toHaveCount(0);
});

test("tapping outside an open menu closes it", async ({ page, isMobile }) => {
  // The toggle only exists below lg.
  if (!isMobile) test.skip();

  await page.goto("/terms");
  const toggle = page.getByRole("button", { name: /open menu/i });
  await toggle.click();
  await expect(page.locator("header[data-open]")).toHaveCount(1);

  // Near the top: below lg the bar is at the bottom, where a tap could land on it.
  await page.mouse.click(40, 80);
  await expect(page.locator("header[data-open]")).toHaveCount(0);
});

test("the toggle still closes the menu itself", async ({ page, isMobile }) => {
  if (!isMobile) test.skip();

  // The outside-tap handler sees the toggle's tap first (capture-phase pointerdown);
  // not excluding the header, it would close the panel and the click reopen it.
  await page.goto("/terms");
  await page.getByRole("button", { name: /open menu/i }).click();
  await expect(page.locator("header[data-open]")).toHaveCount(1);

  await page.getByRole("button", { name: /close menu/i }).click();
  await expect(page.locator("header[data-open]")).toHaveCount(0);
});

test("a link inside the open menu is still clickable", async ({ page, isMobile }) => {
  if (!isMobile) test.skip();

  // Same risk from the other side: a capture-phase pointerdown that closed the
  // panel before the link resolved would make every menu item inert.
  await page.goto("/terms");
  await page.getByRole("button", { name: /open menu/i }).click();
  await expect(page.locator("header[data-open]")).toHaveCount(1);

  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "About" })
    .click();
  await expect(page).toHaveURL(/\/about$/);
});
