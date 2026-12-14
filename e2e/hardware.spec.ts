import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";
import { expectAccessible } from "./checks";

/**
 * The hardware carousel on the homepage.
 *
 * What matters: one slide visible at a time, the tablist drives it from the
 * pointer and the keyboard, and a 5s timer moves it on, drawn as a line under
 * the current tab, with a pause button (Shivanshu, 2026-12-14; the arrows went
 * the same day).
 */

// Panels are asserted by name, never by the bare role: for one frame after a
// switch the outgoing slide can still count as visible (the reduced-motion
// reset turns its `visibility` change into a 0.01ms transition), and a
// strict-mode locator that resolves to two elements does not retry.
const section = (page: import("@playwright/test").Page) =>
  page.locator("section", { has: page.getByRole("heading", { name: "One stop, full house" }) });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await section(page).scrollIntoViewIfNeeded();
});

test("shows one slide at a time and titles the section with an h2", async ({ page }) => {
  const s = section(page);
  await expect(s.getByRole("heading", { level: 2, name: "One stop, full house" })).toBeVisible();
  await expect(s.getByRole("tab")).toHaveCount(8);
  await expect(s.getByRole("tabpanel")).toHaveCount(1);
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});

test("a tab click switches the slide", async ({ page }) => {
  const s = section(page);
  await s.getByRole("tab", { name: "Lighting" }).click();
  await expect(s.getByRole("tab", { name: "Lighting" })).toHaveAttribute("aria-selected", "true");
  await expect(s.getByRole("tabpanel", { name: "Lighting" })).toBeVisible();
});

test("arrow keys, Home and End move the selection", async ({ page }) => {
  const s = section(page);
  await s.getByRole("tab", { name: "Smart lock" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(s.getByRole("tab", { name: "Wall controller" })).toBeFocused();
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
  await page.keyboard.press("End");
  await expect(s.getByRole("tabpanel", { name: "Cameras" })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});

test("moves on by itself after 5s, its line filling under the current tab", async ({ page }) => {
  const s = section(page);
  const tab = s.getByRole("tab", { name: "Smart lock" });
  const line = tab.locator("[data-running]");
  await expect(line).toHaveAttribute("data-running", "true");
  // A straight 2px line along the tab's foot, under its name, full width.
  const [t, l] = [(await tab.boundingBox())!, (await line.boundingBox())!];
  expect(Math.round(l.height)).toBe(2);
  expect(Math.abs(l.y + l.height - (t.y + t.height))).toBeLessThan(1);
  // Filling from the left: its right edge is still short of the tab's.
  expect(Math.abs(l.x - t.x)).toBeLessThan(1);
  expect(l.x + l.width).toBeLessThan(t.x + t.width);
  await expect(s.getByRole("tab", { name: "Wall controller" })).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: 7_000 },
  );
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
});

test("the pause button holds it, and says so", async ({ page }) => {
  const s = section(page);
  const pause = s.getByRole("button", { name: "Pause automatic advance" });
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(6_000);
  await expect(s.getByRole("tab", { name: "Smart lock" })).toHaveAttribute("aria-selected", "true");
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "false");
});

test("never scrolls the page as it moves on, with the carousel half below the fold", async ({
  page,
}) => {
  const s = section(page);
  const bar = s.getByRole("tablist");
  await bar.evaluate((el) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight * 0.55);
  });
  const before = await page.evaluate(() => window.scrollY);
  await expect(s.getByRole("tab", { name: "Wall controller" })).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: 7_000 },
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test("passes axe", async ({ page }) => {
  await expectAccessible(page, { include: "section:has(#hardware)" });
});

// --- The bar, swipe and the push -------------------------------------------

// The tabs run the slides' full width and sit on them with no gap
// (Shivanshu, 2026-12-14); the pause button is a pill of its own at the end.
test("runs the bar the slides' full width, sitting on them", async ({ page }) => {
  const s = section(page);
  const box = (sel: string) =>
    s.evaluate((el, q) => {
      const r = el.querySelector(q)!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }, sel);
  const bar = await s.evaluate((el) => {
    const r = el
      .querySelector('[role="tablist"]')!
      .parentElement!.parentElement!.getBoundingClientRect();
    return { left: r.left, right: r.right, bottom: r.bottom };
  });
  const stage = await box('[role="tabpanel"]');
  expect(Math.abs(bar.left - stage.left)).toBeLessThan(1);
  expect(Math.abs(bar.right - stage.right)).toBeLessThan(1);
  expect(Math.abs(bar.bottom - stage.top)).toBeLessThan(1);
  await expect(s.getByRole("button", { name: /previous|next/i })).toHaveCount(0);
});

test("draws the pause button as a square that darkens on hover", async ({ page, isMobile }) => {
  const pause = section(page).getByRole("button", { name: "Pause automatic advance" });
  const box = (await pause.boundingBox())!;
  expect(Math.round(box.width)).toBe(Math.round(box.height));
  test.skip(isMobile, "hover is a mouse concern");
  const ground = () => pause.evaluate((el) => getComputedStyle(el).backgroundColor);
  const resting = await ground();
  await pause.hover();
  await expect.poll(ground).not.toBe(resting);
  await expect.poll(ground).toBe("rgba(196, 163, 125, 0.5)");
});

/**
 * Both slides' offsets from the stage, held in the middle of the push.
 *
 * A fixed 270ms sleep after the click was the flaky part: on a loaded CI
 * runner the leaving slide was still at 0 when sampled (2026-09-28, twice on
 * iPhone 17), because the click's frame had not landed yet. So this polls
 * until both slides have left their start.
 *
 * Then, in the same call, it pauses both, moves both on by the same amount
 * to the middle of the 800ms push, reads them and lets them go. Paused,
 * because WebKit places a running slide by the clock at each read, not the
 * frame's: read 10ms apart, the two measured 8 to 31px out of step, the sign
 * following the order of the reads, and 0.11px when both were paused first
 * (2026-12-12; a loaded CI runner gave 16px). The middle, because the curve
 * is fastest there: a slide started a frame late measured under 1px where the
 * poll first finds the two moving, and shows in the middle as tens of pixels.
 * Moving both by one amount keeps whatever lies between them.
 */
async function midFlight(s: Locator) {
  type Offset = { dx: number; dy: number; h: number };
  let held: [Offset, Offset] | null = null;
  await expect
    .poll(
      async () => {
        held = await s.evaluate((el) => {
          const slides = ["active", "leaving"].map((state) =>
            el.querySelector(`[data-state="${state}"]`),
          );
          const offset = (slide: Element) => {
            const stage = slide.parentElement!.getBoundingClientRect();
            const r = slide.getBoundingClientRect();
            return { dx: r.left - stage.left, dy: r.top - stage.top, h: stage.height };
          };
          const [incoming, outgoing] = slides;
          if (!incoming || !outgoing) return null;
          if (offset(incoming).dy === 0 || offset(outgoing).dy === 0) return null;
          const animations = [incoming, outgoing].map((slide) => slide.getAnimations()[0]!);
          animations.forEach((animation) => animation.pause());
          const shift = 400 - Number(animations[0]!.currentTime);
          animations.forEach((animation) => {
            animation.currentTime = Number(animation.currentTime) + shift;
          });
          const offsets: [Offset, Offset] = [offset(incoming), offset(outgoing)];
          animations.forEach((animation) => animation.play());
          return offsets;
        });
        return held !== null;
      },
      { timeout: 700, intervals: [20] },
    )
    .toBe(true);
  return held!;
}

test("a switch moves both slides vertically, in opposite halves of the stage", async ({ page }) => {
  const s = section(page);
  await s.getByRole("tab", { name: "Wall controller" }).click();
  const [incoming, outgoing] = await midFlight(s);
  // Next: the incoming slide rises from below, the outgoing one leaves upward.
  expect(incoming!.dy).toBeGreaterThan(0);
  expect(outgoing!.dy).toBeLessThan(0);
  // Together, as one strip: the gap between them is one stage height, to
  // within layout rounding (0.11px on iPhone 17). A real desync (a different
  // curve, or one slide starting a frame late) is tens of pixels here.
  expect(Math.abs(incoming!.dy - outgoing!.dy - incoming!.h)).toBeLessThan(0.5);
  // Vertical only, whatever the direction.
  expect(incoming!.dx).toBe(0);
  expect(outgoing!.dx).toBe(0);
  // And it lands.
  await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
});

test("an earlier tab runs the push the other way", async ({ page }) => {
  const s = section(page);
  await s.getByRole("tab", { name: "Lighting" }).click();
  await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
  await s.getByRole("tab", { name: "Wall controller" }).click();
  const [incoming, outgoing] = await midFlight(s);
  expect(incoming.dy).toBeLessThan(0);
  expect(outgoing.dy).toBeGreaterThan(0);
});

test("a sideways swipe on a phone steps the carousel", async ({ page, isMobile }) => {
  test.skip(!isMobile, "swipe is a touch gesture");
  const s = section(page);
  const stage = s.locator('[role="tabpanel"]').first().locator("..");
  const swipe = async (dx: number) => {
    const box = (await stage.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const common = { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true };
    await stage.dispatchEvent("pointerdown", { ...common, clientX: x, clientY: y });
    await stage.dispatchEvent("pointerup", { ...common, clientX: x + dx, clientY: y + 4 });
  };
  await swipe(-120);
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
  await swipe(120);
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
  // A short drag is a tap, not a swipe.
  await swipe(-12);
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});

test("a sideways trackpad swipe steps the slide and keeps the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "a trackpad gesture is a desktop input");
  const s = section(page);
  const box = (await s.locator('[role="tabpanel"]').first().locator("..").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(120, 0);
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
  // Cancelled, so neither a navigation nor a page scroll came of it.
  expect(new URL(page.url()).pathname).toBe("/");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test("the stage leaves vertical scrolling to the page", async ({ page }) => {
  const touchAction = await section(page)
    .locator('[role="tabpanel"]')
    .first()
    .locator("..")
    .evaluate((el) => getComputedStyle(el).touchAction);
  expect(touchAction).toBe("pan-y");
});

test("keeps the selected tab inside the strip's view on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the strip only scrolls when the bar is narrower than the tabs");
  const s = section(page);
  await s.getByRole("tab", { name: "Cameras" }).evaluate((el) => el.scrollIntoView());
  await s.getByRole("tab", { name: "Cameras" }).click();
  await section(page).scrollIntoViewIfNeeded();
  // The timer wraps to the first tab: the strip must come back to show it.
  await expect(s.getByRole("tab", { name: "Smart lock" })).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: 7_000 },
  );
  await expect
    .poll(() =>
      s.evaluate((el) => {
        const strip = el.querySelector('[role="tablist"]')!.getBoundingClientRect();
        const tab = el.querySelector('[role="tab"][aria-selected="true"]')!.getBoundingClientRect();
        return tab.left >= strip.left - 1 && tab.right <= strip.right + 1;
      }),
    )
    .toBe(true);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the tabs still switch", async ({ page }) => {
    const s = section(page);
    await s.getByRole("tab", { name: "Curtains" }).click();
    await expect(s.getByRole("tabpanel", { name: "Curtains" })).toBeVisible();
  });

  test("nothing moves by itself, so nothing offers a pause, and slides swap without travelling", async ({
    page,
  }) => {
    const s = section(page);
    await expect(s.getByRole("button", { name: /pause/i })).toHaveCount(0);
    await expect(s.locator("[data-running]")).toHaveCount(0);
    await page.waitForTimeout(6_000);
    await expect(s.getByRole("tab", { name: "Smart lock" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await s.getByRole("tab", { name: "Wall controller" }).click();
    await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
    await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
  });
});

test.describe("each slide's CTA", () => {
  test("sits under the description, at the foot of the copy, and opens its page", async ({
    page,
  }) => {
    const s = section(page);
    const slide = s.getByRole("tabpanel", { name: "Smart lock" });
    const body = slide.getByText(/^No keys to cut or lose/);
    const cta = slide.getByRole("link", { name: "View smart locks" });
    await expect(cta).toBeVisible();
    // Both read in one frame: the first slide is still sliding up as the page
    // opens, and two separate reads caught it in two places, putting the CTA
    // 0.67px into the description (Desktop Chrome on CI, 2026-11-02).
    const { bodyBottom, ctaTop } = await body.evaluate(
      (text, link) => ({
        bodyBottom: text.getBoundingClientRect().bottom,
        ctaTop: link!.getBoundingClientRect().top,
      }),
      await cta.elementHandle(),
    );
    expect(ctaTop).toBeGreaterThan(bodyBottom);
    await cta.click();
    await expect(page).toHaveURL(/\/solutions\/smart-lock$/);
  });

  test("only the showing slide's CTA can be reached", async ({ page }) => {
    const s = section(page);
    await expect(s.getByRole("link", { name: /^View / })).toHaveCount(1);
  });
});

test("keyboard focus on a slide's CTA holds the timer", async ({ page }) => {
  // The timer once moved the slide on under the focused link (2026-10-28).
  const s = section(page);
  const cta = s.getByRole("link", { name: "View smart locks" });
  await s.getByRole("tab", { name: "Smart lock" }).focus();
  // Keyboard focus on the CTA without a Tab walk, which WebKit would take past
  // links: a key press, then focus, is :focus-visible in every engine.
  await page.keyboard.press("Shift");
  await cta.focus();
  expect(await cta.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  await expect(cta).toBeFocused();
  await page.waitForTimeout(6_000);
  await expect(cta).toBeFocused();
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});
