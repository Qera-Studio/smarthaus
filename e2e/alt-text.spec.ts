import { test, expect } from "./fixtures";

/**
 * Every picture on every page says what it shows (Shivanshu, 2026-12-03: no
 * picture on the site is decoration). axe passes an empty alt, since that is
 * how a page marks decoration, so this asks for words instead. The loop's
 * copies (the makers' marks, the hero strip) are named too and stay hidden
 * from screen readers, so each is heard once.
 *
 * Desktop Chrome only: the pictures are the same markup on every device.
 */
const PAGES = [
  "/",
  "/about",
  "/contact",
  "/pricing",
  "/faq",
  "/privacy",
  "/terms",
  "/accessibility",
  "/cookie-preferences",
  "/solutions",
  "/solutions/cameras",
  "/solutions/lighting",
  "/solutions/audio",
  "/solutions/ac",
  "/solutions/garage",
  "/solutions/smart-lock",
  "/solutions/wall-controller",
  "/solutions/curtains",
  "/blog",
  "/blog/one-home-five-vendors",
  "/this-page-does-not-exist",
];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "the pictures are identical on every device");
});

for (const path of PAGES) {
  test(`${path}: every picture has alt text`, async ({ page }) => {
    await page.goto(path);
    const missing = await page
      .locator("img")
      .evaluateAll((imgs) =>
        imgs
          .filter((img) => !(img.getAttribute("alt") ?? "").trim())
          .map((img) => img.getAttribute("src") ?? "(no src)"),
      );
    expect(missing, `pictures with no alt text on ${path}`).toEqual([]);
  });
}

test("the solution pages' pictures say what they show, not the page's name", async ({ page }) => {
  await page.goto("/solutions/garage");
  const hero = page.locator("[data-solution-picture] img");
  const alt = (await hero.getAttribute("alt")) ?? "";
  expect(alt.split(" ").length).toBeGreaterThanOrEqual(4);
  expect(alt).not.toBe(await page.getByRole("heading", { level: 1 }).textContent());
});

test("the makers' copies are named but heard once", async ({ page }) => {
  await page.goto("/");
  const copies = page.locator("[data-copy] img[src*='/hero/brands/']");
  expect(await copies.count()).toBeGreaterThan(0);
  for (const name of ["TIS", "Fibaro"]) {
    await expect(page.getByRole("img", { name, exact: true })).toHaveCount(1);
  }
});
