import { expectAccessible, expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * A link to the page already open goes back to its top (LocaleLink). Every
 * internal link on the site is one, so this is what it must leave alone, and
 * only a browser has: a fragment, a new tab, Back and Forward, the solution
 * opening and the other language. That it does go up is process.spec.ts's, and
 * which addresses count as the same page is the component's own test.
 */

const at = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Down the page, and how far that is, once the nav has shrunk into its capsule. */
async function down(page: Page, by = 1500) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), by);
  await expect(page.locator("[data-site-nav]")).toHaveAttribute("data-stuck", "true");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .querySelector("[data-site-nav]")!
            .getAnimations({ subtree: true })
            .filter((a) => a instanceof CSSTransition && a.playState === "running").length,
      ),
    )
    .toBe(0);
  return at(page);
}

/** Every place the page was scrolled to from here on. */
async function watchScroll(page: Page) {
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { __seen: seen });
    addEventListener("scroll", () => seen.push(Math.round(scrollY)), { passive: true });
  });
  return () => page.evaluate(() => (window as unknown as { __seen: number[] }).__seen);
}

const book = (page: Page) => page.locator('[data-site-nav] a[href="/visit"]').first();

/**
 * Press a link where it is drawn, as a mouse does. Playwright's own click
 * first scrolls its target into view, and the stuck bar lies under html's
 * scroll padding, so it moves the page 300px before the press it is testing.
 */
async function press(
  page: Page,
  link: Locator,
  { button, modifier }: { button?: "middle"; modifier?: "ControlOrMeta" } = {},
) {
  const box = (await link.boundingBox())!;
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button });
  if (modifier) await page.keyboard.up(modifier);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expectHydrated(page);
}

test("a link to a place on the page goes to it, and not by way of the top", async ({ page }) => {
  await open(page, "/privacy");
  const link = page.locator('[data-consent-banner]:not([inert]) a[href="/privacy#cookies"]');
  await expect(link).toBeVisible({ timeout: 15_000 });
  const from = await down(page, 9000);
  const seen = await watchScroll(page);
  await link.click();
  const place = page.locator("#cookies");
  await expect(page).toHaveURL(/\/privacy#cookies$/);
  await expect(place).toBeInViewport();
  const { y } = (await place.boundingBox())!;
  const to = await at(page);
  expect(to).toBeGreaterThan(500);
  expect(y).toBeGreaterThanOrEqual(0);
  // From where the visitor was to where the link goes, and no further up.
  expect(Math.min(from, ...(await seen()))).toBeGreaterThanOrEqual(to - 2);
});

test("a press meant for a new tab leaves this one where it is", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "a mouse and a keyboard");
  await withConsentDecided(page);
  await open(page, "/visit");
  const before = await down(page);
  for (const how of [{ modifier: "ControlOrMeta" }, { button: "middle" }] as const) {
    const opened = context.waitForEvent("page");
    await press(page, book(page), how);
    const tab = await opened;
    await expect(tab).toHaveURL(/\/visit$/);
    await tab.close();
    expect(await at(page)).toBe(before);
  }
});

test("Back and Forward find each page where it was left", async ({ page }) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  const packages = await down(page, 900);
  await press(page, book(page));
  await expect(page).toHaveURL(/\/visit$/);
  await expect(page.locator("main form")).toBeVisible();
  await expect.poll(() => at(page)).toBe(0);
  const visit = await down(page);

  await page.goBack();
  await expect(page).toHaveURL(/\/packages$/);
  await expect.poll(() => at(page)).toBe(packages);
  await page.goForward();
  await expect(page).toHaveURL(/\/visit$/);
  await expect.poll(() => at(page)).toBe(visit);

  // And a press that only went back up the page is no step to go back over.
  await press(page, book(page));
  await expect.poll(() => at(page)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/packages$/);
});

test("the other language opens as its own page", async ({ page, isMobile }) => {
  await withConsentDecided(page);
  await open(page, "/visit");
  const toggle = page.locator('a[hreflang="ar"]');
  await (isMobile ? toggle.first() : toggle.last()).click();
  await expect(page).toHaveURL(/\/ar\/visit$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  // Where a press of its own link goes to its own top.
  await expectHydrated(page);
  await down(page);
  await press(page, page.locator('[data-site-nav] a[href="/ar/visit"]').first());
  await expect.poll(() => at(page)).toBe(0);
  await expect(page).toHaveURL(/\/ar\/visit$/);
});

test("a solution still opens from the menu, and its own link there goes to its top", async ({
  page,
  isMobile,
}) => {
  await withConsentDecided(page);
  await page.addInitScript(() => {
    let openings = 0;
    new MutationObserver((records) => {
      openings += records.filter(({ oldValue }) => oldValue === null).length;
      Object.assign(window, { __openings: openings });
    }).observe(document, {
      subtree: true,
      attributeFilter: ["data-solution-opening"],
      attributeOldValue: true,
    });
  });
  const openings = () =>
    page.evaluate(() => (window as unknown as { __openings?: number }).__openings ?? 0);
  const cameras = async () => {
    if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Solutions", exact: true }).click();
    const link = page.locator('[data-site-nav] a[href="/solutions/cameras"]:visible').first();
    await expect(link).toBeVisible();
    return link;
  };
  await open(page, "/contact");
  await down(page, 400);
  await (await cameras()).click();
  await expect(page).toHaveURL(/\/solutions\/cameras$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-solution-opening", "");
  await expect.poll(() => at(page)).toBe(0);
  const ran = await openings();
  const can = await page.evaluate(() => "startViewTransition" in document);
  expect(ran).toBe(can ? 1 : 0);

  await down(page, 800);
  await (await cameras()).click();
  await expect.poll(() => at(page)).toBe(0);
  expect(await openings()).toBe(ran);
  await expect(page).toHaveURL(/\/solutions\/cameras$/);
});

/**
 * Where the keyboard is after a press (WCAG 2.4.3). Next leaves focus where it
 * was, so a link in the footer kept it there while the new page showed its top,
 * and the next Tab went back to the foot. A link after the start of main hands
 * focus to main, so the next Tab is the page's first control; a link in the
 * nav, which comes before main, keeps it.
 */
const inMain = (page: Page) =>
  page.evaluate(() => document.querySelector("main")!.contains(document.activeElement));
const beforeMain = (page: Page) =>
  page.evaluate(
    () =>
      !!document.activeElement &&
      !!(
        document.querySelector("main")!.compareDocumentPosition(document.activeElement) &
        Node.DOCUMENT_POSITION_PRECEDING
      ),
  );

/** The next Tab is main's first control: in main, on screen, and the one Shift+Tab leaves main from. */
async function expectTabStartsMain(page: Page) {
  await page.keyboard.press("Tab");
  await expect.poll(() => inMain(page)).toBe(true);
  await expect(page.locator(":focus")).toBeInViewport();
  const first = await page.evaluate(() => document.activeElement!.outerHTML.slice(0, 120));
  await page.keyboard.press("Shift+Tab");
  expect(await beforeMain(page), `Shift+Tab from ${first}`).toBe(true);
  // And main gave the focus up: no ring, and no place for a press on its text.
  await expect(page.locator("main")).not.toHaveAttribute("tabindex");
}

for (const [lang, prefix] of [
  ["English", ""],
  ["Arabic", "/ar"],
] as const) {
  test(`in ${lang}, a footer link to another page leaves the next Tab at the page's start`, async ({
    page,
  }) => {
    await withConsentDecided(page);
    await open(page, `${prefix}/packages`);
    const title = await page.locator("main h1").textContent();
    await page.locator(`footer a[href="${prefix}/contact"]`).first().focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${prefix}/contact$`));
    await expect(page.locator("main h1")).not.toHaveText(title!);
    await expect.poll(() => at(page)).toBe(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("MAIN");
    // What a screen reader reads on from there: the new page's own title
    // first, with the footer behind main rather than ahead of it.
    const heading = (await page.locator("main").ariaSnapshot()).match(
      /- heading "(.*)" \[level=(\d)\]/,
    );
    expect(heading?.slice(1)).toEqual([(await page.locator("main h1").textContent())!.trim(), "1"]);
    await expectAccessible(page);
    await expectTabStartsMain(page);
  });
}

// Safari gives a tapped link no focus and starts the next Tab from where the
// tap was, so the link itself decides there (iPhone 17 is WebKit).
test("a tap on a footer link leaves the next Tab at the new page's start", async ({ page }) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  const link = page.locator('footer a[href="/contact"]').first();
  await link.scrollIntoViewIfNeeded();
  await press(page, link);
  await expect(page).toHaveURL(/\/contact$/);
  await expect.poll(() => at(page)).toBe(0);
  await expectTabStartsMain(page);
});

test("a link inside main to another page leaves the next Tab in the new page's main", async ({
  page,
}) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  await page.locator('main a[href="/visit"]').first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/visit$/);
  await expect(page.locator("main form")).toBeVisible();
  await expectTabStartsMain(page);
});

test("a footer link to the page already open leaves the next Tab at its start", async ({
  page,
}) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  await page.locator('footer a[href="/packages"]').first().focus();
  expect(await at(page)).toBeGreaterThan(500);
  await page.keyboard.press("Enter");
  await expect.poll(() => at(page)).toBe(0);
  await expectTabStartsMain(page);
});

test("a nav link keeps the keyboard where it was", async ({ page }) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  const logo = page.locator('[data-site-nav] a[href="/"]:visible').first();
  await logo.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-hero]")).toBeVisible();
  await expect(logo).toBeFocused();
  await expect(page.locator("main")).not.toHaveAttribute("tabindex");
});

test("on a phone, the menu's link to the page already open closes the menu as it goes up", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "the phone menu");
  await withConsentDecided(page);
  await open(page, "/visit");
  await page.evaluate(() => window.scrollTo({ top: 1500, behavior: "instant" }));
  await page.getByRole("button", { name: "Open menu" }).click();
  const link = page.locator('[data-site-nav] a[href="/visit"]:visible').first();
  await expect(link).toBeInViewport();
  await press(page, link);
  await expect.poll(() => at(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

test("focus on a control in the stuck bar leaves the page where it is", async ({ page }) => {
  await withConsentDecided(page);
  await open(page, "/packages");
  const before = await down(page);
  // html's scroll padding keeps focus clear of the bar, and the bar lies in
  // it: the browser took the bar's own controls for hidden under it, and
  // scrolled the page 300px up to show what was already on screen.
  for (const control of await page.locator("[data-site-nav] :is(a, button):visible").all()) {
    await control.focus();
    expect(await at(page), await control.evaluate((el) => el.outerHTML.slice(0, 80))).toBe(before);
  }
});
