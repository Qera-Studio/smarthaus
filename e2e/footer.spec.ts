import { test, expect, type Locator } from "./fixtures";
import { expectNoHorizontalOverflow, withConsentDecided } from "./checks";

// The footer's two load-bearing behaviours, invisible to a DOM assertion: only the gap between its
// halves flexes, and its ground bleeds past the 1440px cap to both edges without overflow.

// Viewport geometry, once: a mobile profile set to 1800px measured a 1784px layout viewport. The
// phones cover the footer through smoke.spec.ts and the phone case below.
test.skip(
  ({ isMobile }) => Boolean(isMobile),
  "viewport-geometry assertions; runs on the desktop project only",
);

// The footer's own geometry, without the consent banner, for which the footer
// makes room above its wordmark while it shows (footer-banner.spec.ts).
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

  // The box stops at the 1440px cap; its painted ground must reach both edges. Read AFTER scrolling
  // it into view: off screen the clip threw "clipped area is empty" instead of failing.
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  const footer = (await page.getByRole("contentinfo").boundingBox())!;
  expect(Math.round(footer.width)).toBe(1440);

  // 1x1 captures at each edge and inside, byte-identical as all are flat brown-950. Clamped to the
  // viewport: a footer taller than it would put the midpoint past the bottom edge.
  const y = Math.round(Math.min(Math.max(footer.y + footer.height / 2, 1), 898));
  const px = (x: number) => page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  const [left, right, inside] = await Promise.all([px(1), px(1798), px(900)]);

  expect(left.equals(inside)).toBe(true);
  expect(right.equals(inside)).toBe(true);

  // And the FOOTER for hit testing: as a box-shadow the gutter hit <html>, and the dark cursor dot
  // stayed on the dark ground.
  const edge = await page.evaluate((y) => {
    const el = document.elementFromPoint(1, y);
    const footer = el?.closest("footer");
    return { isFooter: Boolean(footer), cursor: footer ? getComputedStyle(footer).cursor : "" };
  }, y);
  expect(edge.isFooter).toBe(true);
  expect(edge.cursor).toContain("F8F5F0");
});

// Ask your AI (Shivanshu, 2026-12-12). Start, not left: the right edge on an Arabic page.
const HEADINGS = {
  "/about": { pages: "Pages", contact: "Talk to us", ask: "Ask your AI about Smarthaus" },
  "/ar/about": { pages: "الصفحات", contact: "تحدّث إلينا", ask: "اسأل مساعدك الذكي عن Smarthaus" },
} as const;

for (const width of [1280, 1440])
  for (const [path, names] of Object.entries(HEADINGS))
    test(`Ask your AI starts under Pages, its foot level with the contact block's, at ${width}px on ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      const box = async (name: string) =>
        (await footer.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!;
      const rtl = path.startsWith("/ar");
      const start = (b: { x: number; width: number }) => (rtl ? b.x + b.width : b.x);
      const [pages, ask] = [await box(names.pages), await box(names.ask)];
      expect(Math.abs(start(ask) - start(pages))).toBeLessThan(1);
      // The last social chip ends the contact block.
      const foot = async (link: Locator) => {
        const b = (await link.boundingBox())!;
        return b.y + b.height;
      };
      const contact = footer.getByRole("heading", { level: 2, name: names.contact, exact: true });
      const social = contact.locator("..").getByRole("link").last();
      const chatgpt = footer.getByRole("link", { name: /^ChatGPT/ });
      await expect(chatgpt).toBeVisible();
      expect(Math.abs((await foot(chatgpt)) - (await foot(social)))).toBeLessThan(1);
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
    .getByRole("heading", { level: 2, name: "Ask your AI about Smarthaus", exact: true })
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
    "What does Smarthaus do in Dubai? Read smarthaus.ae/packages and smarthaus.ae/faq for its packages, prices and site visit.",
  );
  expect(new URL(page.url()).pathname).toBe("/about");
});

test("Ask your AI wears the contact heading's size, and its marks the headings' ink with a square edge", async ({
  page,
}) => {
  await page.goto("/about");
  const footer = page.getByRole("contentinfo");
  const size = (name: string) =>
    footer
      .getByRole("heading", { level: 2, name, exact: true })
      .evaluate((h) => getComputedStyle(h).fontSize);
  expect(await size("Ask your AI about Smarthaus")).toBe(await size("Talk to us"));

  const links = footer.getByRole("list", { name: "Ask your AI about Smarthaus" }).getByRole("link");
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) {
    const drawn = await link.evaluate((a) => {
      const box = getComputedStyle(a);
      return {
        mark: getComputedStyle(a.querySelector("path")!).fill,
        edge: box.borderTopColor,
        width: box.borderTopWidth,
        radius: box.borderTopLeftRadius,
        ground: box.backgroundColor,
      };
    });
    // brown-100, #f0e9dd, the headings' ink, for the mark and its edge alike.
    const heading = await footer
      .getByRole("heading", { level: 2, name: "Ask your AI about Smarthaus", exact: true })
      .evaluate((h) => getComputedStyle(h).color);
    expect(heading).toBe("rgb(240, 233, 221)");
    expect(drawn).toEqual({
      mark: heading,
      edge: heading,
      width: "1px",
      radius: "0px",
      ground: "rgba(0, 0, 0, 0)",
    });
  }
});

test("an Ask your AI square fills with the ink under the pointer and under keyboard focus, its mark in the ground's colour", async ({
  page,
}) => {
  await page.goto("/about");
  const link = page.getByRole("contentinfo").getByRole("link", { name: /^Claude/ });
  const colours = () =>
    link.evaluate((a) => [
      getComputedStyle(a.querySelector("path")!).fill,
      getComputedStyle(a).backgroundColor,
      getComputedStyle(a).borderTopColor,
    ]);
  // brown-950, the footer's ground, on brown-100, once the transition has run.
  const FILLED = ["rgb(10, 8, 7)", "rgb(240, 233, 221)", "rgb(240, 233, 221)"];
  await link.hover();
  await expect.poll(colours).toEqual(FILLED);
  await page.mouse.move(0, 0);
  await expect
    .poll(colours)
    .toEqual(["rgb(240, 233, 221)", "rgba(0, 0, 0, 0)", "rgb(240, 233, 221)"]);
  await link.focus();
  await expect.poll(colours).toEqual(FILLED);
});

test("the Ask your AI marks are drawn the social icons' size", async ({ page }) => {
  // Shivanshu, 2026-12-12: the social icons' size. Both draw on 20 in 24 of a 16px box, 13.3px
  // across their longer side, measured on the drawn icon, not its frame.
  await page.goto("/about");
  const footer = page.getByRole("contentinfo");
  const longest = (paths: Locator) =>
    paths.evaluateAll((all) =>
      all.map((path) => {
        const b = path.getBoundingClientRect();
        return Math.max(b.width, b.height);
      }),
    );
  const contact = footer.getByRole("heading", { level: 2, name: "Talk to us", exact: true });
  const social = Math.max(...(await longest(contact.locator("..").locator("a svg path"))));
  expect(social).toBeCloseTo(13.33, 1);
  const marks = await longest(
    footer.getByRole("list", { name: "Ask your AI about Smarthaus" }).locator("path"),
  );
  expect(marks).toHaveLength(5);
  for (const mark of marks) expect(Math.abs(mark - social)).toBeLessThan(0.5);
});

test("on an Arabic page the block keeps its size and brown, and reads in the same order", async ({
  page,
}) => {
  await page.goto("/ar/about");
  const footer = page.getByRole("contentinfo");
  const size = (name: string) =>
    footer
      .getByRole("heading", { level: 2, name, exact: true })
      .evaluate((h) => getComputedStyle(h).fontSize);
  expect(await size("اسأل مساعدك الذكي عن Smarthaus")).toBe(await size("تحدّث إلينا"));
  const links = footer
    .getByRole("list", { name: "اسأل مساعدك الذكي عن Smarthaus" })
    .getByRole("link");
  const names = await links.evaluateAll((all) => all.map((a) => a.getAttribute("aria-label")));
  expect(names.map((name) => name!.split(" (")[0])).toEqual([
    "ChatGPT",
    "Claude",
    "Google AI Mode",
    "Perplexity",
    "Grok",
  ]);
  // Right to left, the first sits at the right.
  const [first, last] = [await links.first().boundingBox(), await links.last().boundingBox()];
  expect(first!.x).toBeGreaterThan(last!.x);
});

// Shivanshu, 2026-12-23: the release that is live, on the line of the legal links.
for (const path of ["/", "/ar"])
  test(`the version stands on the legal links' line, after them, on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    const legal = footer.getByRole("navigation", {
      name: path === "/" ? "Legal" : "الشؤون القانونية",
    });
    const last = (await legal.locator("li").last().boundingBox())!;
    const version = footer.getByText(/^(Version|الإصدار) \d+\.\d+\.\d+$/);
    await expect(version).toBeVisible();
    const box = (await version.boundingBox())!;
    expect(Math.abs(box.y + box.height / 2 - (last.y + last.height / 2))).toBeLessThan(2);
    if (path === "/") expect(box.x).toBeGreaterThan(last.x + last.width);
    else expect(box.x + box.width).toBeLessThan(last.x);
  });
