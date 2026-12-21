import { test, expect, type Page } from "./fixtures";
import { expectHydrated, withConsentDecided } from "./checks";

/**
 * Whether the cookie banner will come is settled before the page hydrates
 * (src/lib/consent-boot.ts), and its place is kept from the first paint: laid
 * out where it will stand, unseen and inert until it fades in
 * (consent-arrival.spec.ts). Blocking the app's JavaScript bundles leaves
 * exactly the server HTML plus the inline boot script: what a visitor has in
 * the seconds before hydration on a slow phone, frozen so it can be asserted.
 */
const banner = (page: Page) => page.getByRole("region", { name: "Cookie preferences" });

// The bundles are blocked on purpose, and the browser says so for each one.
// One pattern, not two: Playwright reads a two-item array given to an option
// as [value, options], and the allowance arrived as a single RegExp.
test.use({
  consoleAllow: [
    /^(?:Failed to load resource: net::ERR_FAILED \(|Web Inspector blocked )\S+\/_next\/static\/chunks\/\S+(?:\)$| from loading)/,
  ],
});

/** Scripts only: the stylesheets share the chunks folder, and the CSS gate is under test. */
async function blockBundles(page: Page) {
  await page.route("**/_next/static/chunks/**", (route) =>
    route.request().resourceType() === "script" ? route.abort() : route.continue(),
  );
}

test("a first visit keeps the banner's place before any bundle has run, unseen and out of reach", async ({
  page,
}) => {
  await blockBundles(page);
  await page.goto("/contact");
  await expect(page.locator("html")).toHaveAttribute("data-consent", "ask");
  await expect(page.locator("html")).not.toHaveAttribute("data-consent-ready", /.*/);
  // A box, so it is laid out, and styled, so the stylesheet is live; but with
  // no opacity and inert, since its buttons cannot work yet.
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toHaveCSS("position", "fixed");
  await expect(banner(page)).toHaveCSS("opacity", "0");
  await expect(banner(page)).toHaveAttribute("inert", "");
});

test("a visitor with a choice on file never sees it, even before hydration", async ({ page }) => {
  await withConsentDecided(page);
  await blockBundles(page);
  await page.goto("/contact");
  await expect(page.locator("html")).toHaveAttribute("data-consent", "decided");
  await expect(banner(page)).toBeHidden();
});

test("Global Privacy Control hides it before hydration too", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true }),
  );
  await blockBundles(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-consent", "decided");
  await expect(banner(page)).toBeHidden();
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the banner stays hidden, because its buttons could not work", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveAttribute("data-consent", /.*/);
    await expect(banner(page)).toBeHidden();
    // The no-JS way to the same controls is still there.
    await expect(
      page.locator("footer").getByRole("link", { name: "Cookies", exact: true }),
    ).toBeAttached();
  });
});

test("once hydrated, React owns it: deciding removes it, and it stays gone", async ({ page }) => {
  await page.goto("/");
  await expectHydrated(page);
  await banner(page).getByRole("button", { name: "Decline", exact: true }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expectHydrated(page);
  await expect(page.locator("html")).toHaveAttribute("data-consent", "decided");
  await expect(banner(page)).toHaveCount(0);
});
