import { test, expect, addressFor, type Page } from "./fixtures";
import { expectHydrated } from "./checks";
import { mailFor, uniqueName } from "./mail";

/**
 * The send ceiling: five enquiries from one address go through, the sixth is refused
 * and not sent. Each test pins its own address per project and retry, since locally
 * the projects share one server. Six or seven loads and sends a test: in 30s it
 * failed once on CI's loaded runner (2026-09-28), so three times the budget.
 */
test.describe.configure({ timeout: 90_000 });

const INTEREST = "Smart home for my villa";
/** The enquiry form, scoped to main: the footer has an email field of its own. */
const enquiry = (page: Page) => page.locator("main");
const submit = (page: Page) =>
  enquiry(page).getByRole("button", { name: "Send your message" }).click();

async function fill(page: Page, name: string, phone: string) {
  const form = enquiry(page);
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Phone").fill(phone);
  await form.getByLabel("What are you looking for?").selectOption(INTEREST);
}

async function sendEnquiry(page: Page, name: string) {
  await page.goto("/contact");
  // Hydrated first: on CI's iPhone 17 a tap mid-hydration was dropped (2026-09-26).
  await expectHydrated(page);
  await fill(page, name, "0543755150");
  await submit(page);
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
    await sendEnquiry(page, `${marker} ${i}`);
    await expect(page.getByRole("status"), `send ${i}`).toBeVisible();
  }

  await sendEnquiry(page, `${marker} 6`);
  const alert = enquiry(page).getByRole("alert").filter({ hasText: "Several enquiries" });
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
    await sendEnquiry(page, `${marker} ${i}`);
    await expect(page.getByRole("status")).toBeVisible();
  }
  await sendEnquiry(page, `${marker} kept`);
  const form = enquiry(page);
  await expect(form.getByRole("alert").filter({ hasText: "Several enquiries" })).toBeVisible();
  await expect(form.getByLabel("Name")).toHaveValue(`${marker} kept`);
  await expect(form.getByLabel("Phone")).toHaveValue("0543755150");
  await expect(form.getByLabel("What are you looking for?")).toHaveValue(INTEREST);
});

test("another visitor is unaffected while one is refused", async ({ page, browser }) => {
  await pin(page, "rate-limit-first");
  const marker = uniqueName("Busy");
  // Each send confirmed before the next, or a navigation can abandon one
  // mid-flight and the sixth is not the sixth the server saw.
  for (let i = 1; i <= 5; i += 1) {
    await sendEnquiry(page, `${marker} ${i}`);
    await expect(page.getByRole("status")).toBeVisible();
  }
  await sendEnquiry(page, `${marker} 6`);
  await expect(page.getByRole("alert").filter({ hasText: "Several enquiries" })).toBeVisible();

  const other = await browser.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": addressFor(
        `rate-limit-other:${test.info().project.name}:${test.info().retry}`,
      ),
    },
  });
  const otherPage = await other.newPage();
  await sendEnquiry(otherPage, uniqueName("Other visitor"));
  await expect(otherPage.getByRole("status")).toBeVisible();
  await other.close();
});

test("failed validations do not use up the allowance", async ({ page }) => {
  await pin(page, "rate-limit-typos");
  await page.goto("/contact");
  await expectHydrated(page);
  for (let i = 0; i < 6; i += 1) {
    await fill(page, "Typo", "12");
    // Each refusal answered before the next: the alert left by the one before waited
    // for nothing, and the sixth, still in flight as the page left, logged WebKit's
    // "TypeError: Load failed" (2026-12-04).
    const answered = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === "/contact",
    );
    await submit(page);
    await answered;
    await expect(enquiry(page).getByRole("alert").first()).toBeVisible();
  }
  await sendEnquiry(page, uniqueName("After typos"));
  await expect(page.getByRole("status")).toBeVisible();
});
