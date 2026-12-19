import { test, expect } from "./fixtures";
import { PRICING_PAGE } from "../sanity/seed/pricing-page";
import {
  expectAccessible,
  expectElevateLegible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";

/**
 * The /packages page (/pricing until 2026-12-12): four cards, then the comparison.
 *
 * What the unit suite cannot see is here: that the sticky feature column and
 * the sideways scroll only exist in a real layout, that the page itself never
 * scrolls sideways, and that axe is happy with a focusable scroll region full
 * of nested <details>.
 *
 * Keyed on [data-pricing-comparison]: the module's class names are hashed.
 */

const comparison = (page: import("@playwright/test").Page) =>
  page.locator("[data-pricing-comparison]");

// Consent decided first. On a phone the banner covers the lower half of the
// screen, and on CI's iPhone 17 it sat over the first FAQ question, so the tap
// landed on the banner and the <details> never opened (2026-09-26, screenshot
// in the run). These tests are about the page; the banner has its own suite.
test.beforeEach(async ({ page }) => {
  await withConsentDecided(page);
  await page.goto("/packages");
});

// Pricing became Packages (Shivanshu, 2026-12-12); the old address still lands.
for (const [from, to] of [
  ["/pricing", "/packages"],
  ["/ar/pricing", "/ar/packages"],
] as const) {
  test(`sends ${from} on to ${to}, permanently`, async ({ page }) => {
    const response = await page.request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe(to);
  });
}

// Shivanshu, 2026-12-12: a summary and the top five or six, the rest in the table.
test("shows each card's first six lines and counts the rest", async ({ page }) => {
  for (const tier of PRICING_PAGE.tiers) {
    const name = page.getByRole("heading", { level: 2, name: tier.name, exact: true });
    const card = page.locator("li").filter({ has: name });
    await expect(card.locator("ul > li")).toHaveText(tier.includes.slice(0, 6));
    await expect(card).toContainText(`and ${tier.includes.length - 6} more in the comparison`);
  }
});

test("responds 200, with one h1 and the comparison under an h2", async ({ page }) => {
  const response = await page.goto("/packages");
  expect(response?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Smart home packages" })).toBeVisible();
  await expect(
    comparison(page).getByRole("heading", { level: 2, name: "What each package includes" }),
  ).toBeVisible();
});

// Shivanshu, 2026-12-19: no button on a card, and one under the row for the
// four. Every package goes to the same form.
test("shows the four packages with no button of their own, and one under them", async ({
  page,
}) => {
  const cards = page.locator("[data-tone]");
  await expect(cards).toHaveCount(4);
  await expect(cards.getByRole("link")).toHaveCount(0);
  await expect(cards.getByRole("button")).toHaveCount(0);

  const row = page.locator("ul").filter({ has: page.locator("> [data-tone]") });
  const button = page.locator("main ul:has(> [data-tone]) + div").getByRole("link");
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText("Book a site visit");
  await expect(button).toHaveAttribute("href", "/contact");
  const [list, visit] = [(await row.boundingBox())!, (await button.boundingBox())!];
  expect(visit.y).toBeGreaterThan(list.y + list.height);
  // In the middle of the row, as the homepage's is under its cards.
  expect(Math.abs(visit.x + visit.width / 2 - (list.x + list.width / 2))).toBeLessThanOrEqual(1);
  await button.click();
  await expect(page).toHaveURL("/contact");
});

/**
 * The subgrid is what makes the set read as one comparison rather than four
 * cards: without it each card stacks independently, and its name, its price
 * and its list land at four different heights.
 */
test("lines each part of the four cards up on one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const parts = await page
    .locator("[data-tone]")
    .evaluateAll((cards) =>
      cards.map((card) =>
        Array.from(card.children, (part) => Math.round(part.getBoundingClientRect().top)),
      ),
    );
  expect(parts).toHaveLength(4);
  // Name, tagline, home, price, label, list, and the count of the rest.
  expect(parts[0]).toHaveLength(7);
  for (const card of parts) expect(card).toEqual(parts[0]);
});

// At the list's own gap it read as one more line of it (Shivanshu, 2026-12-19).
test("stands the count of the rest clear of the list", async ({ page }) => {
  for (const card of await page.locator("[data-tone]").all()) {
    const { between, under } = await card.evaluate((el) => {
      const items = [...el.querySelectorAll("li")].map((li) => li.getBoundingClientRect());
      return {
        between: items[1]!.top - items[0]!.bottom,
        under: el.lastElementChild!.getBoundingClientRect().top - items.at(-1)!.bottom,
      };
    });
    expect(under).toBeGreaterThanOrEqual(between * 2.5);
  }
});

// axe cannot see through a picture, and averaging each line's whole box hid a
// name at 3.8:1 until the text came to the start (Shivanshu, 2026-12-19).
for (const path of ["/packages", "/ar/packages"]) {
  test(`holds the Elevate card's words to their contrast on its picture: ${path}`, async ({
    page,
    isMobile,
  }) => {
    // The narrowest four across at 1024, then 1440, and a phone's own width.
    for (const width of isMobile ? [0] : [1024, 1440]) {
      if (width) await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectElevateLegible(page, !isMobile);
    }
  });
}

// Shivanshu, 2026-12-19: the gradient moves while a mouse is on the card.
test.describe("the Elevate card's ground", () => {
  const sheets = (page: import("@playwright/test").Page) =>
    page.locator('[data-tone="image"]').evaluate((el) =>
      ["::before", "::after"].map((sheet) => {
        const { opacity, animationPlayState } = getComputedStyle(el, sheet);
        return `${opacity} ${animationPlayState}`;
      }),
    );
  const still = ["0 paused", "0 paused"];

  test("turns under a mouse, and fades back to the picture when it leaves", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "hover is a mouse concern");
    expect(await sheets(page)).toEqual(still);
    await page.locator('[data-tone="image"]').hover();
    await expect.poll(() => sheets(page)).toEqual(["1 running", "1 running"]);
    await page.mouse.move(0, 0);
    await expect.poll(() => sheets(page)).toEqual(still);
  });

  test("never moves under reduced motion", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover is a mouse concern");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator('[data-tone="image"]').hover();
    await page.waitForTimeout(600);
    expect(await sheets(page)).toEqual(still);
  });

  test("never moves on a touch screen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "a touch screen's");
    await page.locator('[data-tone="image"]').tap({ position: { x: 10, y: 10 } });
    await page.waitForTimeout(600);
    expect(await sheets(page)).toEqual(still);
  });

  // The sheets are wider than the card: they must not reach past it.
  test("keeps its sheets inside the card, under its words", async ({ page }) => {
    const card = page.locator('[data-tone="image"]');
    await expect(card).toHaveCSS("overflow", "clip");
    await expect(card).toHaveCSS("isolation", "isolate");
    expect(await card.evaluate((el) => getComputedStyle(el, "::before").zIndex)).toBe("-1");
    expect(await card.evaluate((el) => getComputedStyle(el, "::after").pointerEvents)).toBe("none");
    await expectNoHorizontalOverflow(page);
  });
});

/**
 * The deck's four starting prices, each said to be one (shown from 2026-11-19,
 * Shivanshu). Only here since 2026-12-19: the homepage's cards show none
 * (checklist 147, e2e/pricing.spec.ts).
 */
test("prints each package's starting price on its card", async ({ page }) => {
  const prices = await page
    .locator("[data-tone]")
    .getByText(/^AED\s[\d,]+$/)
    .allTextContents();
  expect(prices.map((p) => p.replace(/\s/g, " "))).toEqual([
    "AED 16,000",
    "AED 25,000",
    "AED 42,000",
    "AED 68,000",
  ]);
  await expect(page.locator("[data-tone]").getByText("Starting from", { exact: true })).toHaveCount(
    4,
  );
});

// Centred until 2026-12-19 (Shivanshu), as the homepage's were.
for (const path of ["/packages", "/ar/packages"]) {
  test(`sets every card's lines at the start: ${path}`, async ({ page }) => {
    await page.goto(path);
    for (const card of await page.locator("[data-tone]").all()) {
      const { pad, starts } = await card.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const rtl = document.documentElement.dir === "rtl";
        const from = (r: DOMRect) => (rtl ? box.right - r.right : r.left - box.left);
        return {
          pad: parseFloat(getComputedStyle(el).paddingInlineStart) + 1,
          starts: Array.from(el.querySelectorAll(":scope > :is(h2, p), li"), (text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return { tick: text.matches("li"), from: from(range.getBoundingClientRect()) };
          }),
        };
      });
      expect(starts.length).toBeGreaterThan(10);
      // A list line stands after its tick; everything else on the padding.
      for (const { tick, from } of starts) {
        if (tick) expect(from - pad).toBeLessThan(32);
        else expect(Math.abs(from - pad)).toBeLessThan(3);
      }
    }
  });
}

test("opens every section on load", async ({ page }) => {
  const sections = comparison(page).locator("details:not(details details)");
  const count = await sections.count();
  expect(count).toBeGreaterThan(0);
  for (const s of await sections.all()) await expect(s).toHaveAttribute("open", "");
});

test("reveals a row's description on click and hides it again", async ({ page }) => {
  // Hydrated first, as the section's test below is: on iPhone 17 a click
  // before it was lost once (main's 2.0.0 run, 44893252381).
  await expectHydrated(page);
  const row = comparison(page).locator("details details").first();
  const description = row.locator("p");

  await expect(row).not.toHaveAttribute("open", "");
  await expect(description).toBeHidden();

  await row.locator("summary").click();
  await expect(row).toHaveAttribute("open", "");
  await expect(description).toBeVisible();

  await row.locator("summary").click();
  await expect(row).not.toHaveAttribute("open", "");
});

test("collapses a whole section from its summary", async ({ page }) => {
  // Hydrated first. On CI's iPhone 17 a click before it left the section open
  // once (2026-11-01, passed on retry), as rate-limit.spec.ts saw a tap
  // dropped mid-hydration.
  await expectHydrated(page);
  const section = comparison(page).locator("details:not(details details)").first();
  await section.locator("> summary").click();
  await expect(section).not.toHaveAttribute("open", "");
  await expect(section.locator("details details").first()).toBeHidden();
});

/**
 * The scroll region scrolls; the page does not. Both halves matter: a table
 * that fits by crushing its columns passes the second and fails the visitor,
 * and one that overflows the document passes neither.
 */
test("scrolls the comparison sideways at phone width, not the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await comparison(page).scrollIntoViewIfNeeded();

  await expectNoHorizontalOverflow(page);

  const region = comparison(page).getByRole("group", { name: /feature comparison/i });
  const regionOverflows = await region.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(regionOverflows).toBe(true);
});

test("pins the feature column while the tier columns scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await comparison(page).scrollIntoViewIfNeeded();

  const region = comparison(page).getByRole("group", { name: /feature comparison/i });
  const firstCell = comparison(page).locator("details details").first();
  const regionLeft = (await region.boundingBox())!.x;

  const before = (await firstCell.boundingBox())!.x;
  await region.evaluate((el) => {
    el.scrollLeft = 200;
  });
  const after = (await firstCell.boundingBox())!.x;

  // Sticky: it did not move with the scroll, and it sits at the region's edge.
  expect(Math.abs(after - before)).toBeLessThan(2);
  expect(after - regionLeft).toBeLessThan(2);
});

/**
 * The header row holds still against the viewport once the table is scrolled
 * past, under the nav capsule at desktop and at the top edge where the nav is
 * at the bottom. Desktop and tablet only: below md the region is a horizontal
 * scroll container, and nothing inside one can pin to the page.
 */
test("freezes the header row under the nav while the table scrolls", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "Desktop Chrome", "the region scrolls sideways on phones");

  const head = comparison(page).locator("[aria-hidden='true']").first();
  const midTable = await comparison(page)
    .locator("details:not(details details)")
    .nth(3)
    .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, y), midTable);

  // The painted box starts at the viewport's top edge, so nothing scrolling
  // past shows between the capsule and the row; the text sits below the
  // capsule. 76 = --nav-float-inset + --nav-bar-block-size.
  const box = (await head.boundingBox())!;
  expect(Math.round(box.y)).toBe(0);
  const textTop = await head.evaluate((el) => {
    const s = getComputedStyle(el);
    return el.getBoundingClientRect().top + parseFloat(s.paddingTop);
  });
  const nav = (await page.getByRole("banner").boundingBox())!;
  expect(textTop).toBeGreaterThanOrEqual(nav.y + nav.height);
  expect(Math.round(textTop)).toBe(76 + 12);
});

// Noindex until the package deck confirmed every figure (2026-11-19).
test("is open to crawlers now the figures are confirmed", async ({ page }) => {
  const robots = page.locator('meta[name="robots"]');
  await expect(robots).not.toHaveAttribute("content", /noindex/);
  await expect(robots).toHaveAttribute("content", /^index, follow/);
});

test("shows each device's count by package, and the deck's notes", async ({ page }) => {
  const keypads = comparison(page).locator("details details", { hasText: "Lighting keypads" });
  const row = keypads.locator("xpath=../..");
  await expect(row).toContainText("Starter: 3");
  await expect(row).toContainText("Luxe: 20");
  const notes = page.locator('section[aria-labelledby="pricing-notes"] li');
  await expect(notes).toHaveCount(7);
  await expect(notes.last()).toContainText("quoted separately");
});

test("carries no placeholder marks and no em dashes", async ({ page }) => {
  await expect(page.locator("[data-placeholder]")).toHaveCount(0);
  await expectNoEmDash(page.locator("main"));
});

test("answers a handful of pricing questions in the FAQ accordion", async ({ page }) => {
  const faqs = page.locator('section[aria-labelledby="pricing-faqs"]');
  await expect(
    faqs.getByRole("heading", { level: 2, name: "Frequently asked questions" }),
  ).toBeVisible();

  const entries = faqs.locator("details");
  expect(await entries.count()).toBeGreaterThanOrEqual(4);

  const first = entries.first();
  await expect(first).not.toHaveAttribute("open", "");
  // Hydrated first: on iPhone 17 the first question stayed closed 7s after a
  // click made before it (PR #72).
  await expectHydrated(page);
  await first.locator("summary").click();
  await expect(first).toHaveAttribute("open", "");
});

test("closes with a primary to the form and a secondary to the full FAQ", async ({ page }) => {
  await expect(page.getByRole("link", { name: "Book a site visit" }).last()).toHaveAttribute(
    "href",
    "/contact",
  );
  await expect(page.getByRole("link", { name: "Read the full FAQ" })).toHaveAttribute(
    "href",
    "/faq",
  );
});

test("passes axe with no violations", async ({ page }) => {
  await expectAccessible(page);
});

test("the homepage's comparison button now lands here", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Compare the packages" })).toHaveAttribute(
    "href",
    "/packages",
  );
});
