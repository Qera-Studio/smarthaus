import { test, expect } from "./fixtures";
import { line, sentMail, uniqueAddress, uniqueName } from "./mail";

/**
 * With JavaScript off, or before it has loaded on a slow phone, the site still
 * works: the forms post and answer, and links navigate. This is the
 * path a tap takes when it lands before hydration, which CI's WebKit runner
 * showed can happen. Progressive enhancement, asserted rather than assumed.
 */
test.use({ javaScriptEnabled: false });

test("an empty contact form posts and comes back naming both required fields", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send your message" }).click();
  await page.waitForLoadState("load");
  await expect(page.locator("#name-error")).toHaveText(
    "Add your name so we know who we're calling.",
  );
  await expect(page.locator("#phone-error")).toHaveText(
    "Add a phone number so we can call you back.",
  );
  // The summary works without JavaScript too.
  await expect(page.getByRole("alert")).toContainText("Check these before sending:");
});

test("a valid contact form posts, confirms, and the lead email is written", async ({ page }) => {
  const name = uniqueName("NoJS");
  await page.goto("/contact");
  const form = page.locator("main");
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Phone").fill("0509197968");
  await form.getByLabel("What are you looking for?").selectOption("Smart home for my villa");
  await page.getByRole("button", { name: "Send your message" }).click();
  await page.waitForLoadState("load");
  await expect(page.getByRole("status")).toContainText(`Thanks, ${name}`);
  expect(line(await sentMail(name), "Phone")).toBe("+971509197968");
});

// The homepage's one form, and a second one posting without JavaScript. The
// site-visit form's own is in visit.spec.ts.
test("the homepage's email field posts and confirms, and the lead email is written", async ({
  page,
}) => {
  const address = uniqueAddress("NoJS hero");
  await page.goto("/");
  const hero = page.locator("section[data-hero]");
  await hero.getByRole("textbox", { name: "Email" }).fill(address);
  await hero.getByRole("button", { name: "Book a site visit" }).click();
  await page.waitForLoadState("load");
  await expect(hero.getByRole("status")).toContainText("We will reply by email");
  expect(line(await sentMail(address), "Email")).toBe(address);
});

test("a footer link navigates as a plain link", async ({ page }) => {
  await page.goto("/solutions");
  await page.getByRole("link", { name: "FAQs" }).click();
  await expect(page).toHaveURL(/\/faq$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
