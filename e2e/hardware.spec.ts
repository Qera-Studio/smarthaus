import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";
import { contrast, expectAccessible } from "./checks";

/**
 * The hardware carousel on the homepage.
 *
 * What matters: one slide visible at a time, the tablist drives it from the
 * pointer and the keyboard, and a 5s timer moves it on, drawn as a line under
 * the current tab's icon and name, with a pause button (Shivanshu,
 * 2026-12-14). Every tab shows its name, and the bar runs across the stage,
 * the tabs at its start and the buttons at its end (2026-12-15).
 */

// Panels are asserted by name, never by the bare role: for one frame after a
// switch the outgoing slide can still count as visible (the reduced-motion
// reset turns its `visibility` change into a 0.01ms transition), and a
// strict-mode locator that resolves to two elements does not retry.
// By its id, so the Arabic page finds it too.
const section = (page: import("@playwright/test").Page) => page.locator("section:has(#hardware)");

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

test("moves on by itself after 5s, its line under the current tab's icon and name", async ({
  page,
}) => {
  const s = section(page);
  const tab = s.getByRole("tab", { name: "Smart lock" });
  const line = tab.locator("[data-running]");
  await expect(line).toHaveAttribute("data-running", "true");
  // A straight 2px line under the icon and the name, filling from the left.
  const icon = (await tab.locator("img").boundingBox())!;
  const l = (await line.boundingBox())!;
  expect(Math.round(l.height)).toBe(2);
  expect(l.y).toBeGreaterThan(icon.y + icon.height);
  expect(Math.abs(l.x - icon.x)).toBeLessThan(1);
  await expect(s.getByRole("tab", { name: "Wall controller" })).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: 7_000 },
  );
  await expect(s.getByRole("tabpanel", { name: "Wall controller" })).toBeVisible();
});

test("shows every tab's name beside its icon, and names every tab by it", async ({ page }) => {
  const s = section(page);
  for (const tab of await s.getByRole("tab").all()) {
    const name = (await tab.getAttribute("aria-label"))!;
    await expect(tab).toHaveAccessibleName(name);
    // Shown whole: the name's own box, not clipped inside its tab.
    const shown = await tab.evaluate((el) => {
      const text = el.querySelector("span")!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return text.width > 1 && text.left >= box.left - 0.5 && text.right <= box.right + 0.5;
    });
    expect(shown).toBe(true);
    await expect(tab.locator("span").first()).toHaveText(name);
    const box = (await tab.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
});

test("keeps the bar one width as the selection moves", async ({ page }) => {
  const s = section(page);
  const width = () =>
    s.evaluate(
      (el) =>
        el.querySelector('[role="tablist"]')!.parentElement!.parentElement!.getBoundingClientRect()
          .width,
    );
  const before = await width();
  for (const name of ["Air conditioning", "TV and audio", "Garage door"]) {
    await s.getByRole("tab", { name }).click();
    await page.waitForTimeout(400);
    expect(Math.abs((await width()) - before)).toBeLessThan(0.5);
  }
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
  await s.getByRole("tablist").evaluate((el) => {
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

// --- Arrows, swipe and the push -------------------------------------------

/** The four groups in the bar, in DOM order: the tab pill, previous, next, pause. */
function groups(page: import("@playwright/test").Page) {
  return section(page).evaluate((el) => {
    const bar = el.querySelector('[role="tablist"]')!.parentElement!.parentElement!;
    const edges = bar.getBoundingClientRect();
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
        barLeft: edges.left,
        barRight: edges.right,
        stageWidth: bar.parentElement!.getBoundingClientRect().width,
        barWidth: edges.width,
      };
    });
  });
}

// Across the stage: the tabs at its start, the three buttons together at
// its end (Shivanshu, 2026-12-15).
test("the bar runs across the stage: tabs at the start, previous, next and pause at the end", async ({
  page,
}) => {
  const order = await groups(page);
  expect(order.map((o) => o.name)).toEqual([
    "Components",
    "Previous component",
    "Next component",
    "Pause automatic advance",
  ]);
  const lefts = order.map((o) => o.left);
  expect([...lefts].sort((a, b) => a - b)).toEqual(lefts);
  const [pill, , , pause] = order;
  expect(Math.abs(pill!.barWidth - pill!.stageWidth)).toBeLessThan(1);
  expect(Math.abs(pill!.left - pill!.barLeft)).toBeLessThan(1);
  expect(Math.abs(pause!.right - pause!.barRight)).toBeLessThan(1);
  // On screen whole, a phone's included: the strip gives up the width.
  const width = page.viewportSize()!.width;
  for (const g of order) {
    expect(g.left).toBeGreaterThanOrEqual(0);
    expect(g.right).toBeLessThanOrEqual(width);
  }
});

test("mirrors the bar in Arabic: tabs at the right, the buttons at the left", async ({ page }) => {
  await page.goto("/ar");
  await section(page).scrollIntoViewIfNeeded();
  const order = await groups(page);
  const [pill, previous, next, pause] = order;
  expect(Math.abs(pill!.right - pill!.barRight)).toBeLessThan(1);
  expect(Math.abs(pause!.left - pause!.barLeft)).toBeLessThan(1);
  expect(pause!.right).toBeLessThan(next!.left);
  expect(next!.right).toBeLessThan(previous!.left);
  expect(previous!.right).toBeLessThan(pill!.left);
  const width = page.viewportSize()!.width;
  for (const g of order) {
    expect(g.left).toBeGreaterThanOrEqual(0);
    expect(g.right).toBeLessThanOrEqual(width);
  }
});

// The tabs on their glass, and the three buttons floating on the page beside
// them (Shivanshu, 2026-12-19; four separate pills from 2026-10-04, when a gap
// inside one shared glass bar read as no gap at all). The three buttons sit
// one gap apart; the tabs take what room is left, at least that gap.
test("keeps the tabs on glass and floats the three buttons on the page", async ({ page }) => {
  const order = await groups(page);
  const gaps = order.slice(1).map((g, i) => Math.round(g.left - order[i]!.right));
  expect(gaps).toHaveLength(3);
  expect(gaps[1]).toBeGreaterThanOrEqual(8);
  expect(gaps[2]).toBe(gaps[1]);
  expect(gaps[0]).toBeGreaterThanOrEqual(gaps[1]!);
  // The tab pill has a ground; the buttons and the row behind them have none.
  expect(order[0]!.ground).not.toBe("rgba(0, 0, 0, 0)");
  for (const g of order.slice(1)) expect(g.ground).toBe("rgba(0, 0, 0, 0)");
  expect(order[0]!.barGround).toBe("rgba(0, 0, 0, 0)");
});

// Squares the tabs' height, with no stroke and no shadow, so nothing but the
// glyph shows; the glyph darkens on hover, the only hover feedback with the
// drawn cursor gone. 32px to a mouse, 44px to a finger.
test("draws the buttons as bare glyphs whose ink darkens on hover", async ({ page, hasTouch }) => {
  const s = section(page);
  const tab = (await s.getByRole("tab").first().boundingBox())!;
  const controls = [
    s.getByRole("button", { name: "Previous component" }),
    s.getByRole("button", { name: "Next component" }),
    s.getByRole("button", { name: "Pause automatic advance" }),
  ];
  for (const control of controls) {
    const box = (await control.boundingBox())!;
    expect(Math.round(box.width)).toBe(Math.round(box.height));
    expect(Math.round(box.height)).toBe(Math.round(tab.height));
    expect(Math.round(box.height)).toBe(hasTouch ? 44 : 32);
    const edge = await control.evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.borderTopColor, cs.boxShadow];
    });
    expect(edge).toEqual(["rgba(0, 0, 0, 0)", "none"]);
  }
  test.skip(hasTouch, "hover is a mouse concern");
  const ink = () => controls[1]!.locator("svg").evaluate((el) => getComputedStyle(el).opacity);
  expect(await ink()).toBe("0.6");
  await controls[1]!.hover();
  await expect.poll(ink).toBe("1");
});

// With no ground and no stroke, the glyph is all that shows each button, so
// it holds 3:1 on the page behind it at rest (WCAG 1.4.11), and so does the
// focus ring. axe measures text, not an icon: this reads the paint as axe
// reads text, the ink at its opacity flattened over the first ground behind.
test("holds each button's glyph and focus ring at 3:1 on the page", async ({ page }) => {
  const s = section(page);
  await s.getByRole("tab", { selected: true }).focus();
  for (const name of ["Previous component", "Next component", "Pause automatic advance"]) {
    await page.keyboard.press("Tab");
    await expect(s.getByRole("button", { name })).toBeFocused();
    const { ink, alpha, ring, ground, picture } = await page.evaluate(() => {
      const el = document.activeElement!;
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const glyph = [...el.querySelectorAll("svg")].find(
        (g) => getComputedStyle(g).display !== "none",
      )!;
      let alpha = 1;
      let behind: Element | null = glyph;
      while (behind && rgb(getComputedStyle(behind).backgroundColor)[3] === 0) {
        alpha *= Number(getComputedStyle(behind).opacity);
        behind = behind.parentElement;
      }
      const cs = getComputedStyle(behind!);
      return {
        ink: rgb(getComputedStyle(glyph).fill),
        alpha,
        ring: rgb(getComputedStyle(el).outlineColor),
        ground: rgb(cs.backgroundColor),
        picture: cs.backgroundImage,
      };
    });
    // A flat, opaque ground: a picture or a tint would need measuring as painted.
    expect(picture).toBe("none");
    expect(ground[3] ?? 1).toBe(1);
    const shown = ink.slice(0, 3).map((c, i) => c * alpha + ground[i]! * (1 - alpha));
    expect(contrast(shown, ground), `${name}'s glyph`).toBeGreaterThanOrEqual(3);
    expect(contrast(ring, ground), `${name}'s ring`).toBeGreaterThanOrEqual(3);
  }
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
  await s.getByRole("button", { name: "Next component" }).click();
  const [incoming, outgoing] = await midFlight(s);
  // Next: the incoming slide rises from below, the outgoing one leaves upward.
  expect(incoming!.dy).toBeGreaterThan(0);
  expect(outgoing!.dy).toBeLessThan(0);
  // Together, as one strip: the gap between them is one stage height, to
  // within layout rounding (0.11px on iPhone 17). A real desync (a different
  // curve, or one slide starting a frame late) is tens of pixels here.
  expect(Math.abs(incoming!.dy - outgoing!.dy - incoming!.h)).toBeLessThan(0.5);
  // Vertical only, whatever the arrow's direction.
  expect(incoming!.dx).toBe(0);
  expect(outgoing!.dx).toBe(0);
  // And it lands.
  await expect(s.locator('[data-state="leaving"]')).toHaveCount(0);
});

test("previous runs the push the other way", async ({ page }) => {
  const s = section(page);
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

  test("the tabs still switch", async ({ page }) => {
    const s = section(page);
    await s.getByRole("tab", { name: "Curtains" }).click();
    await expect(s.getByRole("tabpanel", { name: "Curtains" })).toBeVisible();
  });

  test("the arrows still work, and the slides swap without travelling", async ({ page }) => {
    const s = section(page);
    // Nothing moves by itself, so nothing offers a pause.
    await expect(s.getByRole("button", { name: /pause/i })).toHaveCount(0);
    await expect(s.locator("[data-running]")).toHaveCount(0);
    await s.getByRole("button", { name: "Next component" }).click();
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
