import { test, expect } from "./fixtures";

/**
 * Element budgets. Every element is parsed, styled, laid out and hydrated on
 * load, on a phone, and they are repeated in the page's embedded React data.
 * On 2026-09-28 the footer alone was 1,284 of the homepage's 1,870 elements,
 * almost all of them RollingText's four spans per letter, and CI Lighthouse
 * measured 350-400ms of blocking time. One span per letter took the homepage
 * to 911, and rolling the footer's links by whole word to 658. Later the same
 * day Shivanshu asked for the per-letter roll back in the footer, which put
 * the homepage at 852 and the footer at 429; the budgets below are those
 * counts plus about a quarter, so growth is a decision rather than a drift.
 *
 * 2026-10-28: the homepage's raised to 1,100 (Shivanshu) for the nav's
 * Solutions panel, which put it at 1,080. The phone's copy of the menu
 * mounts on first use and is not counted here.
 *
 * 2026-11-04: to 1,150 (Shivanshu) for the hero's word-by-word reveal, 22 spans,
 * and the care packages coming back, which put it at 1,111.
 *
 * 2026-11-14: to 1,200 for the hero redesign (the email form, the glass, the
 * makers' marks: three runs of ten, the copies bare images) and the footer's
 * Articles link, which put it at 1,159 with the partner cards gone. Confirmed
 * by Shivanshu the same day.
 *
 * 2026-11-16: to 1,500 (Shivanshu) for the standards section under the
 * figures (the heading's word reveal, six marks), which put it at 1,218
 * with the dither's filter, since dropped.
 *
 * 2026-12-20: to 2,500 (Shivanshu) for the three process cards above the
 * hardware, whose drawings are drawn in the page so that their parts can move,
 * which put it at 2,161.
 *
 * 2026-12-20: the site-visit page's, at its count of 857 plus the quarter.
 *
 * Desktop Chrome only: the markup is the same on every device.
 */
const BUDGETS = [
  { path: "/", page: 2500, footer: 540 },
  { path: "/contact", page: 830, footer: 540 },
  { path: "/visit", page: 1070, footer: 540 },
  { path: "/packages", page: 2000, footer: 540 },
];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "the markup is identical on every device");
});

for (const { path, page: pageBudget, footer: footerBudget } of BUDGETS) {
  test(`${path} stays within its element budget`, async ({ page }) => {
    await page.goto(path);
    const counts = await page.evaluate(() => ({
      page: document.querySelectorAll("body *").length,
      footer: document.querySelectorAll("footer *").length,
    }));
    expect(counts.page, `${path}: ${counts.page} elements`).toBeLessThanOrEqual(pageBudget);
    expect(counts.footer, `footer: ${counts.footer} elements`).toBeLessThanOrEqual(footerBudget);
  });
}
