import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";
import { expectAccessible } from "./checks";

/**
 * The hardware carousel on the homepage.
 *
 * What matters: one slide visible at a time, the tablist drives it from the
 * pointer and the keyboard, the timer can be stopped, and under
 * prefers-reduced-motion it never runs at all.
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

/**
 * Scrolls to where the section's foot meets the screen's: the last place on
 * the way down before the Process stack's first sheet rises over it (the
 * section is held under the stack, Process.tsx). A click that scrolls a link
 * "into view" itself could land where a sheet already covers the section,
 * since a held section's box is where it is pinned, not where it lies; no
 * visitor meets that, as they reach the link before the sheet does. Twice
 * the click landed on a sheet's picture (Desktop Chrome, 2026-12-04).
 */
async function atPinPoint(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    const stack = document.querySelector("[data-process-stack]")!;
    const held = stack.querySelector<HTMLElement>("[data-process-held]")!;
    const top = stack.getBoundingClientRect().top + window.scrollY;
    const pin = top + held.offsetHeight - window.innerHeight;
    window.scrollTo({ top: Math.max(top, pin), behavior: "instant" });
  });
}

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

test("the pause button stops the timer, and a second click restarts it", async ({ page }) => {
  const s = section(page);
  const pause = s.getByRole("button", { name: "Pause automatic advance" });
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(6000);
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
  // Focus is still on the button after the click. That must not hold it.
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await expect(pause.locator("svg").nth(0)).toBeVisible();
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible({ timeout: 8000 });
});

test("the timer runs under a resting pointer and advances on its own", async ({ page }) => {
  const s = section(page);
  await s.getByRole("button", { name: "Pause automatic advance" }).hover();
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible({ timeout: 8000 });
});

test("focus inside the bar pauses it and shows the play glyph", async ({ page }) => {
  const s = section(page);
  const pause = s.getByRole("button", { name: "Pause automatic advance" });
  // Keyboard focus, so :focus-visible is set; locator.focus() alone is not
  // enough for Chromium to treat it as keyboard-originated.
  await page.keyboard.press("Tab");
  await s.getByRole("tab", { name: "Smart lock" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(pause.locator("svg").nth(0)).toBeHidden();
  await expect(pause.locator("svg").nth(1)).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});

test("passes axe", async ({ page }) => {
  await expectAccessible(page, { include: "section:has(#hardware)" });
});

// --- Arrows, swipe and the push -------------------------------------------

/** The four groups in the bar, in DOM order: previous, the tab pill, pause, next. */
function groups(page: import("@playwright/test").Page) {
  return section(page).evaluate((el) => {
    const bar = el.querySelector('[role="tablist"]')!.parentElement!.parentElement!;
    return Array.from(bar.children).map((c) => {
      const r = c.getBoundingClientRect();
      const cs = getComputedStyle(c);
      return {
        name:
          c.getAttribute("aria-label") ??
          c.querySelector('[role="tablist"]')?.getAttribute("aria-label") ??
          null,
        left: r.left,
        right: r.right,
        ground: cs.backgroundColor,
        barGround: getComputedStyle(bar).backgroundColor,
      };
    });
  });
}

test("the bar reads previous, tabs, pause, next, left to right", async ({ page }) => {
  const order = await groups(page);
  expect(order.map((o) => o.name)).toEqual([
    "Previous component",
    "Components",
    "Pause automatic advance",
    "Next component",
  ]);
  const lefts = order.map((o) => o.left);
  expect([...lefts].sort((a, b) => a - b)).toEqual(lefts);
});

// Four separate pills with clear canvas between them, so the controls do not
// read as three more icons in the strip (2026-10-04: a gap inside one shared
// glass bar read as no gap at all).
test("floats each control group as its own pill, with canvas between", async ({ page }) => {
  const order = await groups(page);
  const gaps = order.slice(1).map((g, i) => Math.round(g.left - order[i]!.right));
  expect(gaps).toHaveLength(3);
  for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(8);
  expect(new Set(gaps).size).toBe(1);
  // Each pill has a ground; the row behind them has none, so the gap is page.
  for (const g of order) expect(g.ground).not.toBe("rgba(0, 0, 0, 0)");
  expect(order[0]!.barGround).toBe("rgba(0, 0, 0, 0)");
});

// Square pills for the three plain buttons (2026-10-04: the pause button was
// as wide as a tab and read as one), and a ground that steps one shade along
// the ramp on hover, now the only hover feedback with the drawn cursor gone.
test("draws the arrows and pause as squares that darken on hover", async ({ page, isMobile }) => {
  const s = section(page);
  const controls = [
    s.getByRole("button", { name: "Previous component" }),
    s.getByRole("button", { name: "Pause automatic advance" }),
    s.getByRole("button", { name: "Next component" }),
  ];
  for (const control of controls) {
    const box = (await control.boundingBox())!;
    expect(Math.round(box.width)).toBe(Math.round(box.height));
  }
  test.skip(isMobile, "hover is a mouse concern");
  const ground = () => controls[1]!.evaluate((el) => getComputedStyle(el).backgroundColor);
  const resting = await ground();
  await controls[1]!.hover();
  await expect.poll(ground).not.toBe(resting);
  await expect.poll(ground).toBe("rgba(196, 163, 125, 0.5)");
});

test("the arrows step through the slides and wrap at both ends", async ({ page }) => {
  const s = section(page);
  const next = s.getByRole("button", { name: "Next component" });
  const prev = s.getByRole("button", { name: "Previous component" });
  await next.click();
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
  await expect(s.getByRole("tab", { name: "Wall controller" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await prev.click();
  await prev.click();
  await expect(s.getByRole("tabpanel", { name: "Cameras" })).toBeVisible();
  await next.click();
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});

/**
 * Both slides' offsets from the stage, taken once the push is under way.
 *
 * A fixed 270ms sleep after the click was the flaky part: on a loaded CI
 * runner the leaving slide was still at 0 when sampled (2026-09-28, twice on
 * iPhone 17), because the click's frame had not landed yet. The push takes
 * 800ms, so this polls until both slides have left their start and returns
 * that sample, which is mid-flight by construction.
 */
async function midFlight(s: Locator) {
  type Offset = { dx: number; dy: number; h: number };
  const sample = () =>
    s.evaluate((el) =>
      ["active", "leaving"].map((state) => {
        const slide = el.querySelector(`[data-state="${state}"]`);
        if (!slide) return null;
        const stage = slide.parentElement!.getBoundingClientRect();
        const r = slide.getBoundingClientRect();
        return { dx: r.left - stage.left, dy: r.top - stage.top, h: stage.height };
      }),
    );
  let last: (Offset | null)[] = [];
  await expect
    .poll(
      async () => {
        last = await sample();
        const [incoming, outgoing] = last;
        return Boolean(incoming && outgoing && incoming.dy !== 0 && outgoing.dy !== 0);
      },
      { timeout: 700, intervals: [20] },
    )
    .toBe(true);
  return last as [Offset, Offset];
}

test("a switch moves both slides vertically, in opposite halves of the stage", async ({ page }) => {
  const s = section(page);
  await s.getByRole("button", { name: "Pause automatic advance" }).click();
  await s.getByRole("button", { name: "Next component" }).click();
  const [incoming, outgoing] = await midFlight(s);
  // Next: the incoming slide rises from below, the outgoing one leaves upward.
  expect(incoming!.dy).toBeGreaterThan(0);
  expect(outgoing!.dy).toBeLessThan(0);
  // Together, as one strip: the gap between them is one stage height. Within
  // 2px, not 0.5: WebKit snaps each transformed layer on its own and was
  // measured 1.2px apart mid-flight on iPhone 17. A real desync (a different
  // curve, or one slide starting a frame late) is tens of pixels here.
  expect(Math.abs(incoming!.dy - outgoing!.dy - incoming!.h)).toBeLessThan(2);
  // Vertical only, whatever the arrow's direction.
  expect(incoming!.dx).toBe(0);
  expect(outgoing!.dx).toBe(0);
  // And it lands.
  await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
});

test("previous runs the push the other way", async ({ page }) => {
  const s = section(page);
  await s.getByRole("button", { name: "Pause automatic advance" }).click();
  await s.getByRole("button", { name: "Previous component" }).click();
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
  await s.getByRole("button", { name: "Pause automatic advance" }).click();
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
  await s.getByRole("button", { name: "Pause automatic advance" }).click();
  await s.getByRole("tab", { name: "Cameras" }).evaluate((el) => el.scrollIntoView());
  await s.getByRole("tab", { name: "Cameras" }).click();
  await section(page).scrollIntoViewIfNeeded();
  await s.getByRole("button", { name: "Next component" }).click();
  // Wrapped to the first tab: the strip must come back to show it.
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

  test("never autoplays, and the tabs still switch", async ({ page }) => {
    const s = section(page);
    await expect(s.getByRole("button", { name: "Pause automatic advance" })).toHaveCount(0);
    await page.waitForTimeout(6000);
    await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
    await s.getByRole("tab", { name: "Curtains" }).click();
    await expect(s.getByRole("tabpanel", { name: "Curtains" })).toBeVisible();
  });

  test("the arrows still work, and the slides swap without travelling", async ({ page }) => {
    const s = section(page);
    await s.getByRole("button", { name: "Next component" }).click();
    await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
    await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
  });
});

test.describe("each slide's CTA", () => {
  test("sits under the description, at the foot of the copy, and opens solutions", async ({
    page,
  }) => {
    const s = section(page);
    await s.getByRole("button", { name: "Pause automatic advance" }).click();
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
    await atPinPoint(page);
    await cta.click();
    await expect(page).toHaveURL(/\/solutions$/);
  });

  test("only the showing slide's CTA can be reached", async ({ page }) => {
    const s = section(page);
    await expect(s.getByRole("link", { name: /^View / })).toHaveCount(1);
  });
});

test("the timer runs 3s a slide", async ({ page }) => {
  const s = section(page);
  const interval = await s.evaluate((el) =>
    getComputedStyle(el).getPropertyValue("--hardware-interval").trim(),
  );
  expect(interval).toBe("3s");
});

test("keyboard focus on a slide's CTA holds the slide still", async ({ page }) => {
  // The 3s timer used to move the slide on under the focused link.
  const s = section(page);
  const cta = s.getByRole("link", { name: "View smart locks" });
  await s.getByRole("tab", { name: "Smart lock" }).focus();
  // Keyboard focus on the CTA without a Tab walk, which WebKit would take past
  // links: a key press, then focus, is :focus-visible in every engine.
  await page.keyboard.press("Shift");
  await cta.focus();
  expect(await cta.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  await expect(cta).toBeFocused();
  await page.waitForTimeout(4_000);
  await expect(cta).toBeFocused();
  await expect(s.getByRole("tabpanel", { name: "Smart lock" })).toBeVisible();
});
