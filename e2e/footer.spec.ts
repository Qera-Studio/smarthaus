import { test, expect } from "./fixtures";
import { expectNoHorizontalOverflow, withConsentDecided } from "./checks";

/**
 * The footer's two load-bearing behaviours, both of which are invisible to a
 * DOM assertion and easy to break silently:
 *
 *   1. Only the gap flexes. The top and bottom halves keep their natural
 *      height at any viewport, and the spacer between them absorbs the slack.
 *   2. The ground bleeds past the 1440px body cap to both viewport edges,
 *      without creating horizontal overflow.
 */

/**
 * These are viewport-geometry tests: they drive the window to specific sizes
 * and assert the resulting layout. On a mobile device profile that is not
 * meaningful — Playwright's mobile contexts carry their own isMobile and
 * deviceScaleFactor, so a setViewportSize to 1800px does not produce an
 * 1800px layout viewport (it measured 1784px), and the emulated device is
 * being asked to behave like a desktop window it will never be. The
 * behaviours under test are not device-specific, so they run once.
 *
 * The mobile profiles still cover the footer through smoke.spec.ts, and
 * through the mobile-specific case below, which sets its own phone viewport.
 */
test.skip(
  ({ isMobile }) => Boolean(isMobile),
  "viewport-geometry assertions; runs on the desktop project only",
);

// The footer's own geometry, without the consent banner, whose height the
// footer adds to its padding while the banner shows.
test.beforeEach(async ({ page }) => {
  await withConsentDecided(page);
});

/** Read the three children of the footer: top, spacer, bottom. */
async function measure(page: import("@playwright/test").Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  return page.evaluate(() => {
    const kids = Array.from(document.querySelector("footer")!.children);
    const h = (i: number) => Math.round(kids[i]!.getBoundingClientRect().height);
    return { top: h(0), spacer: h(1), bottom: h(2) };
  });
}

test("only the gap flexes as the viewport grows", async ({ page }) => {
  const short = await measure(page, 1440, 800);
  const tall = await measure(page, 1440, 1080);

  // Both halves keep their natural height...
  expect(tall.top).toBe(short.top);
  expect(tall.bottom).toBe(short.bottom);
  // ...and the extra viewport height lands in the spacer, nowhere else.
  expect(tall.spacer).toBeGreaterThan(short.spacer);
});

test("footer fills the viewport on a tall desktop window", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto("/");
  const box = (await page.getByRole("contentinfo").boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(1080);
});

test("footer grows past the viewport rather than crushing on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const m = await measure(page, 390, 844);
  // The spacer is at its floor — the content, not the viewport, sets the height.
  expect(m.top).toBeGreaterThan(400);
  const box = (await page.getByRole("contentinfo").boundingBox())!;
  expect(box.height).toBeGreaterThan(844);
});

test("the ground bleeds past the content cap without horizontal overflow", async ({ page }) => {
  // Wider than --content-max (1440px), so the cap and the viewport differ.
  await page.setViewportSize({ width: 1800, height: 900 });
  await page.goto("/");

  await expectNoHorizontalOverflow(page);

  // The footer box itself stops at the 1440px cap — that is expected. What
  // must be true is that its painted ground still reaches both edges.
  //
  // Scrolled into view first, and the box read AFTER the scroll. The clip below
  // is viewport-relative while boundingBox is viewport-relative too, so the two
  // only agree once the footer is actually on screen. Before the homepage had
  // content, it always was; the moment the page grew past one viewport the
  // midpoint landed outside the capture and the screenshot threw "clipped area
  // is empty" rather than failing an assertion.
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  const footer = (await page.getByRole("contentinfo").boundingBox())!;
  expect(Math.round(footer.width)).toBe(1440);

  // Compare the rendered pixels — a 1x1 capture at each viewport edge and one
  // inside the footer, all of which must be byte-identical because all three
  // are flat brown-950.
  // Clamped to the viewport at both ends: the midpoint is the ideal sample, but
  // a footer taller than the viewport would put it past the bottom edge and the
  // capture would throw again.
  const y = Math.round(Math.min(Math.max(footer.y + footer.height / 2, 1), 898));
  const px = (x: number) => page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  const [left, right, inside] = await Promise.all([px(1), px(1798), px(900)]);

  expect(left.equals(inside)).toBe(true);
  expect(right.equals(inside)).toBe(true);

  // And the ground is the FOOTER for hit testing, not just paint. It used to
  // be a box-shadow, which paints but is not hit-testable, so the pointer in
  // the gutter was over <html> and kept the dark cursor dot on the dark
  // ground. The bleed is a pseudo-element now, so a hit test at the edge
  // resolves to the footer and inherits its light dot.
  const edge = await page.evaluate((y) => {
    const el = document.elementFromPoint(1, y);
    const footer = el?.closest("footer");
    return { isFooter: Boolean(footer), cursor: footer ? getComputedStyle(footer).cursor : "" };
  }, y);
  expect(edge.isFooter).toBe(true);
  expect(edge.cursor).toContain("F8F5F0");
});

/**
 * Ask your AI (Shivanshu, 2026-12-12): from lg it starts where the link
 * columns start and level with the contact block, so its heading shares the
 * Pages heading's start edge and the contact heading's top. Start, not left:
 * the right edge on an Arabic page.
 */
const HEADINGS = {
  "/about": { pages: "Pages", contact: "Talk To Us", ask: "Ask your AI about us" },
  "/ar/about": { pages: "الصفحات", contact: "تحدّث إلينا", ask: "اسأل مساعدك الذكي عنّا" },
} as const;

for (const width of [1280, 1440])
  for (const [path, names] of Object.entries(HEADINGS))
    test(`Ask your AI starts under Pages, level with the contact block, at ${width}px on ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      const box = async (name: string) =>
        (await footer.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!;
      const rtl = path.startsWith("/ar");
      const start = (b: { x: number; width: number }) => (rtl ? b.x + b.width : b.x);
      const [pages, contact, ask] = [
        await box(names.pages),
        await box(names.contact),
        await box(names.ask),
      ];
      expect(Math.abs(start(ask) - start(pages))).toBeLessThan(1);
      expect(Math.abs(ask.y - contact.y)).toBeLessThan(1);
      await expect(footer.getByRole("link", { name: /^ChatGPT/ })).toBeVisible();
    });

test("below lg, Ask your AI comes last in the top half, under the link columns", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  const install = (await footer
    .getByRole("heading", { level: 2, name: "What we install", exact: true })
    .boundingBox())!;
  const ask = (await footer
    .getByRole("heading", { level: 2, name: "Ask your AI about us", exact: true })
    .boundingBox())!;
  expect(ask.y).toBeGreaterThan(install.y + install.height);
  await expectNoHorizontalOverflow(page);
});

test("a press opens the assistant in a new tab with the question typed, and the page stays put", async ({
  page,
  context,
}) => {
  // Answered here, so no run of the suite ever reaches an assistant.
  await context.route(/^https:\/\/chatgpt\.com\//, (route) =>
    route.fulfill({ contentType: "text/plain", body: "ok" }),
  );
  await page.goto("/about");
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    page
      .getByRole("contentinfo")
      .getByRole("link", { name: /^ChatGPT/ })
      .click(),
  ]);
  await tab.waitForLoadState();
  expect(new URL(tab.url()).searchParams.get("q")).toBe(
    "What does Smarthaus (smarthaus.ae) do in Dubai, and what is working with them like?",
  );
  expect(new URL(page.url()).pathname).toBe("/about");
});
