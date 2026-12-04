import { test, expect } from "./fixtures";
import { expectAccessible, expectNoEmDash } from "./checks";

test("homepage loads", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Smarthaus/);
});

test("homepage passes axe accessibility checks", async ({ page }) => {
  await page.goto("/");
  await expectAccessible(page);
});

// The chrome on every page: the contact bar, the nav and the footer. Their
// labels are read too, which is where the logo's em dash hid until 2026-12-04.
test("the bar, the nav and the footer have no em dash, in text or labels", async ({ page }) => {
  await page.goto("/");
  await expectNoEmDash(page.getByRole("complementary", { name: "Contact Smarthaus" }));
  await expectNoEmDash(page.locator("header"));
  await expectNoEmDash(page.locator("footer"));
});
