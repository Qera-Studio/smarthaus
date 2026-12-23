import { test, expect } from "./fixtures";
import { expectAccessible, expectHydrated, expectNoEmDash, withConsentDecided } from "./checks";

// /faq: the smoke suite, every answer in the HTML open or not, and in search with FAQPage data
// since every answer was confirmed (2026-11-19).
test.describe("/faq", () => {
  test("responds 200 with one h1", async ({ page }) => {
    const response = await page.goto("/faq");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(
      page.getByRole("heading", { level: 1, name: "Frequently asked questions" }),
    ).toBeAttached();
  });

  test("passes axe accessibility checks", async ({ page }) => {
    await page.goto("/faq");
    await expectAccessible(page);
  });

  test("answers are in the DOM while collapsed", async ({ page }) => {
    await page.goto("/faq");
    // Why <details>: a closed answer is still text a crawler and a screen reader can reach.
    const answer = page.getByText(/^Anywhere in the UAE\.$/);
    await expect(answer).toBeAttached();
  });

  // By element: Chromium gives a bare <summary> no role getByRole("button") can match. The
  // "announced as a control" test below guards its accessible name.
  const disclosure = (page: import("@playwright/test").Page) =>
    page.locator("details").filter({ hasText: "Where do you work?" }).first();

  test("a question opens and closes on click", async ({ page }) => {
    // Consent decided: on CI's iPhone 17 the banner sat over this question and took the tap
    // (2026-09-27).
    await withConsentDecided(page);
    await page.goto("/faq");
    const question = disclosure(page);
    await expect(question).not.toHaveAttribute("open", /.*/);
    await question.locator("summary").click();
    await expect(question).toHaveAttribute("open", /.*/);
    // Closing again matters as much as opening: a row that only opens is a
    // one-way door on a page of 41 of them.
    await question.locator("summary").click();
    await expect(question).not.toHaveAttribute("open", /.*/);
  });

  test("is keyboard operable", async ({ page }) => {
    await page.goto("/faq");
    // 2.1.3 Keyboard (No Exception) is adopted (docs/project-guide.md): nothing may style or wrap
    // <summary> out of its native focus and Enter.
    const question = disclosure(page);
    const summary = question.locator("summary");
    await summary.focus();
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(question).toHaveAttribute("open", /.*/);
  });

  test("each question is announced with its question as the name and its state", async ({
    page,
  }) => {
    await withConsentDecided(page); // the banner can take the tap; see above
    await page.goto("/faq");
    const question = disclosure(page);
    const summary = question.locator("summary");

    // The accessible name is the question itself — the chevron is aria-hidden,
    // so it cannot leak into the name.
    await expect(summary).toHaveAccessibleName("Where do you work?");

    // The open state, the reason for <details> over a div, from the AX tree: what the control
    // reports, not the attribute on <details>.
    const expanded = async () =>
      summary.evaluate((el) => (el.parentElement as HTMLDetailsElement).open);
    expect(await expanded()).toBe(false);
    await summary.click();
    expect(await expanded()).toBe(true);
  });

  test("arriving from the footer link lands at the top of the page", async ({ page }) => {
    // The legal shell's smooth scrolling once animated a route change's reset and settled short of
    // the top (scrollY 75), the nav in its capsule; globals.scss arms it only under a :target.
    await page.goto("/solutions");
    // A client-side route change: on CI's WebKit a tap before hydration went nowhere.
    await expectHydrated(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole("link", { name: "FAQs" }).click();
    await page.waitForURL("**/faq");

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    // And therefore the nav is in its full top-of-page state, not the capsule.
    await expect(page.locator("[data-stuck]")).toHaveCount(0);
  });

  test("the ToC follows the section being read", async ({ page, isMobile }) => {
    // Below lg the rail is not rendered at all; from lg it must be there.
    test.skip(isMobile, "the phones are below lg, where there is no rail");
    await page.goto("/faq");
    await expect(page.locator("nav", { hasText: "On this page" })).toBeVisible();

    const activeLabel = () =>
      page
        .locator('[data-active="true"]')
        .textContent()
        .then((t) => t?.trim());

    // A heading above the reading line is named: the line once sat at 35%, a section behind.
    for (const [id, label] of [
      ["what-it-costs", "Cost"],
      ["your-existing-home", "Your home"],
      ["for-designers", "For designers"],
    ] as const) {
      await page.evaluate((anchor) => {
        const h = document.getElementById(anchor)!;
        window.scrollTo({
          top: window.scrollY + h.getBoundingClientRect().top - 200,
          behavior: "instant" as ScrollBehavior,
        });
      }, id);
      await expect.poll(activeLabel).toBe(label);
    }
  });

  test("the ToC marks the last section once the page is fully scrolled", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the phones are below lg, where there is no rail");
    await page.goto("/faq");
    await expect(page.locator("nav", { hasText: "On this page" })).toBeVisible();

    // The last sections' headings never reach the reading line: without the end-of-page case the
    // rail stranded on the second-to-last.
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant" as ScrollBehavior,
      }),
    );
    await expect
      .poll(() =>
        page
          .locator('[data-active="true"]')
          .textContent()
          .then((t) => t?.trim()),
      )
      .toBe("For designers");
  });

  test("no em dashes in the copy, including the collapsed answers", async ({ page }) => {
    await page.goto("/faq");
    // textContent, not innerText: every answer here starts closed.
    await expectNoEmDash(page.locator("main"));
  });

  test("is in search with its page schema, now every answer is confirmed", async ({ page }) => {
    await page.goto("/faq");
    await expect(page.locator('head meta[name="robots"]')).not.toHaveAttribute(
      "content",
      /noindex/,
    );
    // The two flip together (isFaqPublishable in src/sanity/content.ts), inverted on 2026-11-19. Its
    // FAQPage carries the four ticked questions (2026-12-04; the fixed price out since row 237, whose
    // Arabic took /ar/faq over 4 KB): all forty are 11.5 KB (metadata.spec.ts).
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ""));
    expect(blocks.join("")).toContain('"WebPage"');
    const faq = JSON.parse(blocks.find((block) => block.includes('"FAQPage"'))!) as {
      mainEntity: { name: string }[];
    };
    expect(faq.mainEntity.map((question) => question.name)).toEqual([
      "Are you licensed?",
      "Where do you work?",
      "What does a system cost?",
      "Will I be locked into one brand?",
    ]);
    // Every question it hands over is on the page.
    for (const { name } of faq.mainEntity) {
      await expect(page.getByText(name, { exact: true })).toHaveCount(1);
    }
    await expect(page.locator("[data-placeholder]")).toHaveCount(0);
  });
});
