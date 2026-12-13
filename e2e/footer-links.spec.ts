import { test, expect, type Page } from "./fixtures";
import { SITE_SETTINGS } from "../sanity/seed/site-settings";

/**
 * What every footer link promises, on every device: where it goes, how it
 * opens, and what it tells a screen reader. The geometry lives in
 * footer.spec.ts, which runs on the desktop project only.
 */

const footer = (page: Page) => page.locator("footer");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("every external footer link opens a new tab without handing over the opener", async ({
  page,
}) => {
  const external = footer(page).locator('a[href^="http"]');
  const count = await external.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const link = external.nth(i);
    const href = await link.getAttribute("href");
    await expect(link, `${href} target`).toHaveAttribute("target", "_blank");
    const rel = ((await link.getAttribute("rel")) ?? "").split(/\s+/);
    expect(rel, `${href} rel`).toEqual(expect.arrayContaining(["noopener", "noreferrer"]));
  }
});

test("the phone link dials the E.164 number and shows the grouped one", async ({ page }) => {
  const tel = footer(page).locator('a[href^="tel:"]');
  await expect(tel).toHaveCount(1);
  await expect(tel).toHaveAttribute("href", "tel:+971543755150");
  await expect(tel).toContainText("+971 54 375 5150");
});

test("the email link opens a message to the published address", async ({ page }) => {
  const mail = footer(page).locator('a[href^="mailto:"]');
  await expect(mail).toHaveCount(1);
  await expect(mail).toHaveAttribute("href", "mailto:hello@smarthaus.ae");
});

test.describe("social links", () => {
  const socials = (page: Page) => footer(page).locator("ul a[aria-label^='Smarthaus on']");

  test("there are seven, each with an accessible name and a hidden icon", async ({ page }) => {
    await expect(socials(page)).toHaveCount(7);
    // WhatsApp is the official logo as an image, named as its link is; the
    // rest are hidden paths. Either way the link's label is its name.
    for (const link of await socials(page).all()) {
      const img = link.locator("img");
      // The link's label says the new tab as well; the picture only what it is.
      if (await img.count())
        await expect(img).toHaveAttribute(
          "alt",
          (await link.getAttribute("aria-label"))!.replace(" (opens in a new tab)", ""),
        );
      else await expect(link.locator("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });

  test("WhatsApp is the real channel and says so plainly", async ({ page }) => {
    const whatsapp = footer(page).getByRole("link", {
      name: "Smarthaus on WhatsApp (opens in a new tab)",
      exact: true,
    });
    // The message starts with the page it was sent from: here the homepage.
    await expect(whatsapp).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/\d+\?text=Hi%2C%20I%20have%20a%20question%20about%20https%3A%2F%2Fsmarthaus\.ae$/,
    );
    await expect(whatsapp).toHaveAttribute("target", "_blank");
    // The full-colour logo actually loaded, not a broken image box. Lazy since
    // 2026-12-04, so it loads as the footer comes near the screen.
    await whatsapp.scrollIntoViewIfNeeded();
    await expect
      .poll(() => whatsapp.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });

  // Live since 2026-11-20 (Shivanshu).
  for (const [platform, href] of [
    ["Instagram", "https://www.instagram.com/smarthaus.dxb/"],
    ["Facebook", "https://www.facebook.com/profile.php?id=61596663210810"],
    ["LinkedIn", "https://www.linkedin.com/company/smarthaus-smart-home-automation"],
    // Live with their marks since 2026-12-12 (Shivanshu).
    ["TikTok", "https://www.tiktok.com/@smarthaus.home.aut"],
    ["Snapchat", "https://www.snapchat.com/add/smarthaus.ae"],
  ]) {
    test(`${platform} goes to the Smarthaus profile, named as the profile`, async ({ page }) => {
      const link = footer(page).getByRole("link", {
        name: `Smarthaus on ${platform} (opens in a new tab)`,
        exact: true,
      });
      await expect(link).toHaveAttribute("href", href!);
    });
  }

  test("shows the opening hours with the contact details", async ({ page }) => {
    await expect(footer(page).getByText("Monday to Saturday, 9am to 6pm")).toBeVisible();
  });

  for (const platform of ["X"]) {
    test(`${platform} tells a screen reader the profile is coming soon`, async ({ page }) => {
      // Until the real profile exists the link lands on the platform's home
      // page, so its accessible name must not promise the Smarthaus profile.
      const link = footer(page).getByRole("link", {
        name: `Smarthaus on ${platform} (profile coming soon) (opens in a new tab)`,
        exact: true,
      });
      await expect(link).toHaveCount(1);
      const href = new URL((await link.getAttribute("href"))!);
      expect(href.pathname).toBe("/");
    });
  }
});

test.describe("the newsletter field", () => {
  test("is disabled, with its reason tied to it for assistive technology", async ({ page }) => {
    const input = footer(page).getByLabel("Email address");
    await expect(input).toBeDisabled();
    await expect(footer(page).getByRole("button", { name: "Submit" })).toBeDisabled();
    const note = await input.getAttribute("aria-describedby");
    expect(note).toBeTruthy();
    await expect(page.locator(`#${note}`)).toHaveText("Newsletter opens soon.");
  });

  test("cannot be typed into, so no address is taken and silently dropped", async ({ page }) => {
    const input = footer(page).getByLabel("Email address");
    await input.fill("someone@example.com", { force: true }).catch(() => {});
    await expect(input).toHaveValue("");
  });
});

/**
 * The install links went to the coming-soon /solutions until 2026-12-12; now
 * they are the nav's solutions, each to its own page, and every one answers.
 */
test("the install links land on the solution pages, which answer", async ({ page }) => {
  const install = footer(page).getByRole("list", { name: "What we install" }).getByRole("link");
  const items = SITE_SETTINGS.solutionsMenu.items;
  await expect(install).toHaveCount(items.length);
  for (const [i, link] of (await install.all()).entries()) {
    const href = `/solutions/${items[i]!.id}`;
    await expect(link).toHaveAttribute("href", href);
    expect((await page.request.get(href)).status()).toBe(200);
  }
});

test("every in-page fragment a footer link points to exists on its page", async ({ page }) => {
  const hrefs = await footer(page)
    .locator('a[href*="#"]')
    .evaluateAll((links) =>
      links
        .map((link) => link.getAttribute("href")!)
        .filter((href) => href.startsWith("/") && !href.startsWith("/#")),
    );
  // May be empty today; the test above is what keeps this from being vacuous
  // about the install links, and this still catches any fragment added later.
  const missing: string[] = [];
  for (const href of hrefs) {
    const [path, id] = href.split("#") as [string, string];
    await page.goto(path);
    if ((await page.locator(`[id="${id}"]`).count()) === 0) missing.push(href);
  }
  expect(missing).toEqual([]);
});

test("on a touch screen each Ask your AI square takes a finger 44px wide, though drawn at 32", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "the wider tap area is for a coarse pointer only");
  const links = footer(page).locator("a[data-ai-ask]");
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) {
    await link.scrollIntoViewIfNeeded();
    const box = (await link.boundingBox())!;
    expect(Math.round(box.width)).toBe(32);
    // 5px below the drawn square, inside the 44px area: still this link.
    const hit = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.dataset.aiAsk ?? null,
      { x: box.x + box.width / 2, y: box.y + box.height + 5 },
    );
    expect(hit).toBe(await link.getAttribute("data-ai-ask"));
  }
});
