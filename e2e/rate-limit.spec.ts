import { test, expect, addressFor, takeCardBlurOff, type Page } from "./fixtures";
import { expectHydrated } from "./checks";
import { mailFor, uniqueName } from "./mail";

/**
 * The send ceiling as a visitor meets it: five enquiries from one address go
 * through, the sixth is refused with its own message, and nothing is sent.
 * Emails land in the e2e mail sink, so this costs no Resend quota.
 *
 * Each test pins its own address, per project and retry, because locally every
 * project shares one server and would otherwise share one bucket.
 *
 * Slow, by design: each test is six or seven full page loads and submits,
 * hydration waited for every time, on WebKit in the iPhone project. Inside
 * the default 30s budget that failed once and passed on retry on CI's loaded
 * runner (2026-09-28, "another visitor is unaffected"), and the no-flaky rule
 * made it a red required check. Three times the budget is the sends, not slack.
 */
test.describe.configure({ timeout: 90_000 });

async function sendShort(page: Page, name: string) {
  await page.goto("/");
  // Hydrated first. On CI's iPhone 17 a tap that landed mid-hydration was
  // dropped outright (2026-09-26: no navigation, no confirmation, the name
  // still in the field), so the send never reached the limiter this file is
  // about. The before-hydration post is no-js.spec.ts's subject, not this one.
  await expectHydrated(page);
  const form = page.locator('section[aria-labelledby="home-enquiry"]');
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Phone").fill("0543755150");
  await form.getByRole("button", { name: "Book a site visit" }).click();
}

async function pin(page: Page, label: string) {
  const info = test.info();
  await page.context().setExtraHTTPHeaders({
    "x-forwarded-for": addressFor(
      `${label}:${info.project.name}:${info.retry}:${info.repeatEachIndex}`,
    ),
  });
}

test("five sends go through, and the sixth is refused with its own message", async ({ page }) => {
  await pin(page, "rate-limit-sixth");
  const marker = uniqueName("Limit");
  for (let i = 1; i <= 5; i += 1) {
    await sendShort(page, `${marker} ${i}`);
    await expect(page.getByRole("status"), `send ${i}`).toBeVisible();
  }

  await sendShort(page, `${marker} 6`);
  const alert = page
    .locator('section[aria-labelledby="home-enquiry"]')
    .getByRole("alert")
    .filter({ hasText: "Several enquiries" });
  await expect(alert).toContainText(
    "Several enquiries have come from here in the last few minutes, so this one was not sent. Try again in a few minutes.",
  );
  await expect(alert.getByRole("link", { name: "Message us on WhatsApp" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);

  // Five emails written, and not a sixth.
  await expect.poll(async () => (await mailFor(marker)).length).toBe(5);
  expect(await mailFor(`${marker} 6`)).toEqual([]);
});

test("a refused visitor keeps what they typed", async ({ page }) => {
  await pin(page, "rate-limit-refill");
  const marker = uniqueName("Refill");
  for (let i = 1; i <= 5; i += 1) {
    await sendShort(page, `${marker} ${i}`);
    await expect(page.getByRole("status")).toBeVisible();
  }
  await sendShort(page, `${marker} kept`);
  const form = page.locator('section[aria-labelledby="home-enquiry"]');
  await expect(form.getByRole("alert").filter({ hasText: "Several enquiries" })).toBeVisible();
  await expect(form.getByLabel("Name")).toHaveValue(`${marker} kept`);
  await expect(form.getByLabel("Phone")).toHaveValue("0543755150");
});

test("another visitor is unaffected while one is refused", async ({
  page,
  browser,
  browserName,
}) => {
  await pin(page, "rate-limit-first");
  const marker = uniqueName("Busy");
  // Each send confirmed before the next, or a navigation can abandon one
  // mid-flight and the sixth is not the sixth the server saw.
  for (let i = 1; i <= 5; i += 1) {
    await sendShort(page, `${marker} ${i}`);
    await expect(page.getByRole("status")).toBeVisible();
  }
  await sendShort(page, `${marker} 6`);
  await expect(page.getByRole("alert").filter({ hasText: "Several enquiries" })).toBeVisible();

  const other = await browser.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": addressFor(
        `rate-limit-other:${test.info().project.name}:${test.info().retry}`,
      ),
    },
  });
  // A context made here gets no fixtures: hold the card blur as they do.
  if (browserName === "webkit") await takeCardBlurOff(other);
  const otherPage = await other.newPage();
  await sendShort(otherPage, uniqueName("Other visitor"));
  await expect(otherPage.getByRole("status")).toBeVisible();
  await other.close();
});

test("failed validations do not use up the allowance", async ({ page }) => {
  await pin(page, "rate-limit-typos");
  const form = page.locator('section[aria-labelledby="home-enquiry"]');
  await page.goto("/");
  await expectHydrated(page);
  for (let i = 0; i < 6; i += 1) {
    await form.getByLabel("Name").fill("Typo");
    await form.getByLabel("Phone").fill("12");
    // Each refusal answered before the next. From the second on, the alert
    // left by the one before is already on screen, so it alone waited for
    // nothing: the sixth was still in flight when sendShort left the page,
    // never reached the limiter, and WebKit logged its cancelled fetch as
    // "TypeError: Load failed" (2026-12-04).
    const answered = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === "/",
    );
    await form.getByRole("button", { name: "Book a site visit" }).click();
    await answered;
    await expect(form.getByRole("alert").first()).toBeVisible();
  }
  await sendShort(page, uniqueName("After typos"));
  await expect(page.getByRole("status")).toBeVisible();
});
