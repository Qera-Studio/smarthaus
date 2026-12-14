import { test, expect, type Locator } from "./fixtures";
import { withConsentDecided } from "./checks";

/**
 * The cursor is the brown dot everywhere, controls included. It used to be
 * hidden over buttons (`cursor: none`) and component stylesheets set the hand
 * elsewhere; both are gone on the client's call. Asserted in a real browser
 * with a fine pointer: the computed cursor over each kind of control is the
 * same dot html carries, or the light dot on a dark ground.
 *
 * One exception, on the client's call (Shivanshu, 2026-12-13): over the hero
 * strip's cards there is no cursor, and the card's tag, which follows the
 * pointer, takes its place (StripControls).
 */

test.skip(({ isMobile }) => isMobile, "the cursor is a mouse concern");

test.beforeEach(async ({ page }) => {
  await withConsentDecided(page);
  await page.goto("/");
});

const DARK_DOT = "%2314110E";
/** The hero strip's card links, over which the tag stands in for the cursor. */
const TAG_LINKS = "[data-hero-strip] li > a";
const LIGHT_DOT = "%23F8F5F0";

async function cursorOf(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  await control.hover();
  return control.evaluate((el) => getComputedStyle(el).cursor);
}

test("html carries the dark dot", async ({ page }) => {
  const root = await page.evaluate(() => getComputedStyle(document.documentElement).cursor);
  expect(root).toContain(DARK_DOT);
});

test("the nav and hero CTAs show the dot, not a hand and not nothing", async ({ page }) => {
  for (const control of [
    page.locator("header").getByRole("link", { name: "Book a site visit" }),
    // The hero's booking button, which sends its email field (2026-11-14).
    page.locator("section[data-hero]").getByRole("button", { name: "Book a site visit" }),
  ]) {
    expect(await cursorOf(control)).toContain(DARK_DOT);
  }
});

test("the hero's email field shows a dot, not the text cursor's bar alone", async ({ page }) => {
  const field = page.locator("section[data-hero]").getByRole("textbox", { name: "Email" });
  expect(await cursorOf(field)).toContain("data:image/svg+xml");
});

test("a Button link and everything inside it show the dot", async ({ page }) => {
  const link = page.getByRole("link", { name: "Compare the packages" });
  expect(await cursorOf(link)).toContain(DARK_DOT);
  const inner = await link.evaluate((el) =>
    Array.from(el.querySelectorAll("*")).map((c) => getComputedStyle(c).cursor),
  );
  for (const c of inner) expect(c).toContain(DARK_DOT);
});

test("the carousel's tabs and pause button show the dot", async ({ page }) => {
  expect(await cursorOf(page.getByRole("tab").first())).toContain(DARK_DOT);
  expect(await cursorOf(page.getByRole("button", { name: "Pause automatic advance" }))).toContain(
    DARK_DOT,
  );
});

test("a control on a dark ground shows the light dot", async ({ page }) => {
  const link = page.locator("footer").getByRole("link").first();
  expect(await cursorOf(link)).toContain(LIGHT_DOT);
});

test("form fields and their labels show the dot on the contact page", async ({ page }) => {
  await page.goto("/contact");
  const field = page.getByRole("textbox").first();
  expect(await cursorOf(field)).toContain("data:image/svg+xml");
  const label = page.locator("label").first();
  expect(await cursorOf(label)).toContain("data:image/svg+xml");
});

test("no element on the homepage uses any cursor but a dot, but the cards' tags", async ({
  page,
}) => {
  const others = await page.evaluate(
    (tagLinks) =>
      Array.from(document.querySelectorAll("body *"))
        .map((el) => ({
          el: el.outerHTML.slice(0, 80),
          cursor: getComputedStyle(el).cursor,
          tag: Boolean(el.closest(tagLinks)),
        }))
        .filter(({ cursor }) => !cursor.includes("data:image/svg+xml"))
        .filter(({ cursor, tag }) => !(tag && cursor === "none")),
    TAG_LINKS,
  );
  expect(others).toEqual([]);
});

test("over the hero's cards there is no cursor, and nowhere else", async ({ page }) => {
  // StripControls sets data-hand once hydrated; before that nothing moves
  // the tag, so the dot rightly stays. Read only after it is set.
  await expect(page.locator("[data-hero-strip]")).toHaveAttribute("data-hand", "");
  const cursors = await page
    .locator(TAG_LINKS)
    .evaluateAll((links) => links.map((link) => getComputedStyle(link).cursor));
  expect(cursors.length).toBeGreaterThan(0);
  expect(new Set(cursors)).toEqual(new Set(["none"]));
  const none = await page.evaluate(
    (tagLinks) =>
      Array.from(document.querySelectorAll("body *")).filter(
        (el) => getComputedStyle(el).cursor === "none" && !el.closest(tagLinks),
      ).length,
    TAG_LINKS,
  );
  expect(none).toBe(0);
});
