import { test, expect } from "./fixtures";
import { PRICING_PAGE } from "../sanity/seed/pricing-page";
import {
  expectAccessible,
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

test("shows the four packages, each reaching the enquiry form", async ({ page }) => {
  await expect(page.locator("[data-tone]")).toHaveCount(4);
  // Scoped to the cards: the nav and the closing prompt say the same words.
  const ctas = page.locator("[data-tone]").getByRole("link", { name: "Book a site visit" });
  await expect(ctas).toHaveCount(4);
  for (const cta of await ctas.all()) await expect(cta).toHaveAttribute("href", "/contact");
});

// Moved from the homepage's spec on 2026-12-12, when the homepage's cards
// lost their buttons: only this page's cards carry them now.
/**
 * The subgrid is what makes the set read as one comparison rather than four
 * cards: without it each card stacks independently and the buttons land at
 * four different heights.
 */
test("lines the four buttons up on one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const ctas = page.locator("[data-tone]").getByRole("link", { name: "Book a site visit" });
  await ctas.first().scrollIntoViewIfNeeded();

  const tops = await ctas.evaluateAll((els) =>
    els.map((e) => Math.round(e.getBoundingClientRect().top)),
  );

  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
});

/**
 * The Elevate card's CTA is the solid band. Its hover swipes: the band
 * empties and the ground runs back in from the start edge in 300ms
 * (Shivanshu, 2026-11-04), ending as it began.
 */
test("swipes the Elevate card's CTA on hover, ending as it began", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover is a mouse concern");
  const cta = page.locator('[data-tone="image"]').getByRole("link", { name: "Book a site visit" });
  await cta.scrollIntoViewIfNeeded();
  const BROWN_950 = "rgb(10, 8, 7)";
  expect(await cta.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BROWN_950);
  const ink = await cta.evaluate((el) => getComputedStyle(el).color);

  await cta.hover();
  const swipe = await cta.evaluate((el) => {
    const [animation] = el.getAnimations();
    animation!.pause();
    const name = (animation as CSSAnimation).animationName;
    const duration = animation!.effect!.getComputedTiming().duration;
    animation!.currentTime = 0;
    const from = getComputedStyle(el).backgroundSize;
    animation!.finish();
    return { name, duration, from };
  });
  expect(swipe.name).toMatch(/button-swipe$/);
  expect(swipe.duration).toBe(300);
  expect(swipe.from).toBe("0% 100%");

  await expect.poll(() => cta.evaluate((el) => getComputedStyle(el).color)).toBe(ink);
  await expectAccessible(page);
});
/**
 * Elevate's ground is the standards section's picture (Shivanshu,
 * 2026-12-15), which axe cannot see through. Each line of the card is
 * measured against the picture under it, as painted: the card's copy hidden,
 * the screenshot's mean colour under each line's box, and the line's ink laid
 * over it at its own opacity, as the browser blends, in sRGB. 4.5:1, or 3:1
 * for large text.
 */
test("holds the Elevate card's copy to its contrast on the standards ground", async ({ page }) => {
  const card = page.locator('[data-tone="image"]');
  await card.scrollIntoViewIfNeeded();
  await expect
    .poll(() => card.evaluate((el) => getComputedStyle(el).backgroundImage))
    .toContain("ground-portrait.webp");
  const scale = await page.evaluate(() => devicePixelRatio);
  const lines = await card.evaluate((el) => {
    const origin = el.getBoundingClientRect();
    const texts = el.querySelectorAll<HTMLElement>(
      ":scope > h2, :scope > h3, :scope > p > span, :scope > p:not(:has(span)), :scope > ul > li",
    );
    return Array.from(texts, (text) => {
      const r = text.getBoundingClientRect();
      const style = getComputedStyle(text);
      let opacity = 1;
      for (let at: Element | null = text; at && at !== el.parentElement; at = at.parentElement)
        opacity *= Number(getComputedStyle(at).opacity);
      const size = parseFloat(style.fontSize);
      const bold = Number(style.fontWeight) >= 700;
      return {
        text: text.textContent!.slice(0, 30),
        x: r.x - origin.x,
        y: r.y - origin.y,
        w: r.width,
        h: r.height,
        ink: style.color.match(/\d+/g)!.slice(0, 3).map(Number),
        opacity,
        large: size >= 24 || (bold && size >= 18.66),
      };
    });
  });
  expect(lines.length).toBeGreaterThan(8);
  await card.evaluate((el) => {
    for (const child of el.children) (child as HTMLElement).style.visibility = "hidden";
  });
  const box = (await card.boundingBox())!;
  const png = await page.screenshot({ clip: box, scale: "device" });
  const grounds = await page.evaluate(
    async ({ b64, regions }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const { data, width } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return regions.map(({ x0, y0, x1, y1 }) => {
        const sum = [0, 0, 0];
        let n = 0;
        for (let y = Math.max(0, Math.floor(y0)); y < Math.min(bitmap.height, y1); y++) {
          for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, x1); x++) {
            const i = (y * width + x) * 4;
            for (let k = 0; k < 3; k++) sum[k]! += data[i + k]!;
            n++;
          }
        }
        return sum.map((v) => v / n);
      });
    },
    {
      b64: png.toString("base64"),
      regions: lines.map(({ x, y, w, h }) => ({
        x0: x * scale,
        y0: y * scale,
        x1: (x + w) * scale,
        y1: (y + h) * scale,
      })),
    },
  );
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  for (const [i, line] of lines.entries()) {
    const ground = grounds[i]!;
    const ink = line.ink.map((v, k) => v * line.opacity + ground[k]! * (1 - line.opacity));
    const [light, dark] = [luminance(ink), luminance(ground)].sort((a, b) => b - a);
    const ratio = (light! + 0.05) / (dark! + 0.05);
    expect
      .soft(ratio, `"${line.text}" at ${ratio.toFixed(2)}:1`)
      .toBeGreaterThanOrEqual(line.large ? 3 : 4.5);
  }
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

// Centred here, the one exception to the start (Shivanshu, 2026-12-15); the
// homepage's cards start (2026-12-19, e2e/pricing.spec.ts).
test("centres every card's lines", async ({ page }) => {
  for (const card of await page.locator("[data-tone]").all()) {
    const offsets = await card.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const middle = box.left + box.width / 2;
      return Array.from(
        el.querySelectorAll(":scope > h2, :scope > p, :scope > ul > li"),
        (text) => {
          const range = document.createRange();
          range.selectNodeContents(text);
          const r = range.getBoundingClientRect();
          return Math.abs(r.left + r.width / 2 - middle);
        },
      );
    });
    // A tick sits before each list line, so those are off centre by half of it.
    for (const offset of offsets) expect(offset).toBeLessThan(12);
  }
});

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
