import { ui } from "../src/content/ui";
import { expectAccessible, expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * The Solutions menu (Figma 4678:50257, built 2026-10-28).
 *
 * From lg it is a panel under the bar, exactly the scrolled capsule's width
 * and place, so a menu open while the bar shrinks never changes size: under
 * the tall bar it floats 8px below with its own frame, and once the bar has
 * shrunk the two join into one box. Below lg a tap on Solutions slides the
 * links out and the eight solutions in, with Back to return; a swipe on the
 * picture moves through them.
 */

const header = (page: Page) => page.locator("header");
const zone = (page: Page) => header(page).locator("[data-menu-zone]");
const trigger = (page: Page) => zone(page).locator("> button");
const panel = (page: Page) => zone(page).locator("[data-menu-panel]");
const panelLinks = (page: Page) => panel(page).locator("ul a");
const activeIndex = (links: ReturnType<typeof panelLinks>) =>
  links.evaluateAll((all) => all.findIndex((a) => a.hasAttribute("data-shown")));

/** The panel fully open: its last item has finished arriving. */
async function expectOpen(page: Page) {
  await expect(header(page)).toHaveAttribute("data-menu", /^(hover|focus)$/);
  await expect(panel(page).locator("li").last()).toHaveCSS("opacity", "1");
}

async function box(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, bottom: r.bottom };
    });
}

/**
 * The bar as drawn from lg: from its frame's start half to its end half. The
 * header's own box keeps its rest width while the capsule shrinks inside it
 * (Nav.module.scss, "The shrink, without layout"), so the capsule is what the
 * halves draw, not the header's box.
 */
async function drawnBar(page: Page) {
  return header(page).evaluate((el) => {
    const start = el.querySelector('[data-nav-frame="start"]')!.getBoundingClientRect();
    const end = el.querySelector('[data-nav-frame="end"]')!.getBoundingClientRect();
    return { x: start.left, y: start.top, width: end.right - start.left, bottom: start.bottom };
  });
}

test.describe("from lg", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the panel is the desktop's");
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
  });

  /**
   * Every frame for `ms`: where the capsule's glass ends and the panel ends,
   * how far the glass reaches, and how much of each glass shows.
   */
  const frames = (page: Page, ms: number) =>
    page.evaluate(async (duration) => {
      const header = document.querySelector("header")!;
      const panel = header.querySelector("[data-menu-panel]")!;
      const out: { glass: number; panel: number; reach: number; opacity: number; own: string }[] =
        [];
      const end = performance.now() + duration;
      while (performance.now() < end) {
        const after = getComputedStyle(header, "::after");
        const barFoot = header.getBoundingClientRect().bottom;
        out.push({
          glass: barFoot - parseFloat(after.insetBlockEnd),
          panel: panel.getBoundingClientRect().bottom,
          reach: Number(after.getPropertyValue("--nav-reach")),
          opacity: Number(after.opacity),
          own: getComputedStyle(panel).backdropFilter,
        });
        await new Promise(requestAnimationFrame);
      }
      return out;
    }, ms);

  test.describe("a bar collapsing over an open menu", () => {
    const openThenScroll = async (page: Page) => {
      await trigger(page).focus();
      await expectOpen(page);
      await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
    };

    test("no curtain: the glass already reaches the panel's foot at every frame", async ({
      page,
    }) => {
      await openThenScroll(page);
      const seen = await frames(page, 700);
      expect(seen.length).toBeGreaterThan(5);
      for (const frame of seen) {
        expect(frame.reach).toBe(1);
        // Within a frame's rounding of where the panel ends.
        expect(Math.abs(frame.glass - frame.panel)).toBeLessThan(1.5);
      }
    });

    test("the panel is never clear: one glass or the other shows throughout", async ({ page }) => {
      await openThenScroll(page);
      const seen = await frames(page, 700);
      // The capsule's fades in as the panel's own lets go.
      expect(seen.at(-1)!.opacity).toBe(1);
      expect(seen.at(-1)!.own).toBe("none");
      for (const frame of seen) {
        const blur = Number(frame.own.match(/blur\(([\d.]+)px\)/)?.[1] ?? 0);
        expect(frame.opacity > 0.2 || blur > 2).toBe(true);
      }
    });

    test("and back: the bar expanding under an open menu moves nothing either", async ({
      page,
    }) => {
      await openThenScroll(page);
      await frames(page, 700);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      for (const frame of await frames(page, 600)) {
        expect(frame.reach).toBe(1);
        expect(Math.abs(frame.glass - frame.panel)).toBeLessThan(1.5);
      }
    });
  });

  test("closing, the glass and the panel fold as one, with no gap between them", async ({
    page,
  }) => {
    await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
    await expect(header(page)).toHaveAttribute("data-stuck", "true");
    // By coordinates: hover() can scroll a sticky bar's page back to the top,
    // and on the tall bar this glass is not showing at all.
    const link = (await trigger(page).boundingBox())!;
    await page.mouse.move(link.x + link.width / 2, link.y + link.height / 2);
    await expectOpen(page);
    await page.mouse.move(40, 800);
    await expect(header(page)).not.toHaveAttribute("data-menu");
    const seen = await frames(page, 1_000);
    const folding = seen.filter((frame) => frame.reach > 0 && frame.reach < 1);
    expect(folding.length).toBeGreaterThan(2);
    await expect(header(page)).toHaveAttribute("data-stuck", "true");
    for (const frame of folding) expect(Math.abs(frame.glass - frame.panel)).toBeLessThan(1.5);
  });

  // A button lays out as an inline block, which set "Solutions" a pixel
  // above "Packages" and the rest (found 2026-12-04).
  // Arabic's labels of two words wrapped to the row's own measured width and
  // stood higher than the rest, into each other (found 2026-12-21).
  for (const path of ["/", "/ar"]) {
    test(`the four links sit level and apart, Solutions, a button, with them (${path})`, async ({
      page,
    }) => {
      await page.goto(path);
      const boxes = await header(page)
        .locator("nav > ul > li > :first-child > span")
        .evaluateAll((spans) =>
          spans
            .map((span) => span.getBoundingClientRect())
            .map(({ top, left, right, height }) => ({ top, left, right, height }))
            .sort((a, b) => a.left - b.left),
        );
      expect(boxes).toHaveLength(4);
      for (const [i, link] of boxes.entries()) {
        expect(link.top).toBeCloseTo(boxes[0]!.top, 1);
        expect(link.height).toBeCloseTo(boxes[0]!.height, 1);
        if (i) expect(link.left - boxes[i - 1]!.right).toBeCloseTo(24, 0);
      }
    });
  }

  test("hovering Solutions opens the eight solutions under the bar", async ({ page }) => {
    await expect(panel(page)).toBeHidden();
    await trigger(page).hover();
    await expectOpen(page);
    await expect(panelLinks(page)).toHaveText([
      "Cameras",
      "Lighting",
      "Audio",
      "AC",
      "Garage",
      "Smart lock",
      "Wall controller",
      "Curtains",
    ]);
    await expectAccessible(page);
  });

  test("under the tall bar it is the capsule's width, 8px below, on the page's centre", async ({
    page,
  }) => {
    await trigger(page).hover();
    await expectOpen(page);
    const menu = await box(page, "[data-menu-panel]");
    const bar = await drawnBar(page);
    const capsule = await header(page).evaluate(
      (el) =>
        parseFloat(getComputedStyle(el).getPropertyValue("--nav-stuck-size")) ||
        // calc() is not resolved in a custom property: measure it on a probe.
        (() => {
          const probe = document.createElement("div");
          probe.style.inlineSize = "var(--nav-stuck-size)";
          el.append(probe);
          const width = probe.getBoundingClientRect().width;
          probe.remove();
          return width;
        })(),
    );
    expect(Math.abs(menu.width - capsule)).toBeLessThan(1);
    expect(Math.abs(menu.y - (bar.bottom + 8))).toBeLessThan(1);
    const centre = await page.evaluate(() => document.documentElement.clientWidth / 2);
    expect(Math.abs(menu.x + menu.width / 2 - centre)).toBeLessThan(1);
  });

  test("scrolled with the menu open, the bar closes in to meet it as one box", async ({ page }) => {
    await trigger(page).hover();
    await expectOpen(page);
    const before = await box(page, "[data-menu-panel]");
    // Keep the pointer on the panel while the page scrolls under it.
    await page.mouse.move(before.x + before.width / 2, before.y + 100);
    await page.mouse.wheel(0, 500);
    await expect(header(page)).toHaveAttribute("data-stuck", "true");
    await expect
      .poll(async () => {
        const [menu, bar] = [await box(page, "[data-menu-panel]"), await drawnBar(page)];
        return Math.round(menu.y - bar.bottom) + " " + Math.round(bar.width - menu.width);
      })
      .toBe("0 0");
    const after = await box(page, "[data-menu-panel]");
    expect(Math.abs(after.width - before.width)).toBeLessThan(1);
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    await expect(header(page)).toHaveAttribute("data-menu", /^(hover|focus)$/);
    // No frame between the two: both edges are transparent. The bar's frame
    // is its two halves.
    for (const half of await header(page).locator("[data-nav-frame]").all()) {
      await expect(half).toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)");
      // And no shadow across the seam: the bar's own would show through the
      // panel's glass as a band.
      await expect(half).toHaveCSS("box-shadow", "none");
    }
    await expect(panel(page)).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    // One glass for both: the capsule's layer reaches down over the panel,
    // which has none of its own, and ends just inside the panel's frame.
    await expect(header(page)).toHaveCSS("backdrop-filter", "none");
    await expect(panel(page)).toHaveCSS("backdrop-filter", "none");
    await expect(panel(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect
      .poll(async () => {
        const reach = await header(page).evaluate(
          (el) => -parseFloat(getComputedStyle(el, "::after").bottom),
        );
        const bar = await box(page, "header");
        const menu = await box(page, "[data-menu-panel]");
        // The layer's foot: the bar's padding edge, plus its reach.
        return Math.round(bar.bottom - 1 + reach - (menu.bottom - 1));
      })
      .toBe(0);
    expect(await header(page).evaluate((el) => getComputedStyle(el, "::after").opacity)).toBe("1");
  });

  test("on the shrunk bar it opens downward from the capsule's foot", async ({ page }) => {
    await page.mouse.wheel(0, 500);
    await expect(header(page)).toHaveAttribute("data-stuck", "true");
    await page.waitForTimeout(600);
    await trigger(page).hover();
    await expectOpen(page);
    const [menu, bar] = [await box(page, "[data-menu-panel]"), await drawnBar(page)];
    expect(Math.abs(menu.y - bar.bottom)).toBeLessThan(1);
    expect(Math.abs(menu.x - bar.x)).toBeLessThan(1);
    expect(Math.abs(menu.width - bar.width)).toBeLessThan(1);
  });

  test("the pointer can cross from Solutions down to the panel without closing it", async ({
    page,
  }) => {
    await trigger(page).hover();
    await expectOpen(page);
    const link = (await trigger(page).boundingBox())!;
    const target = (await panelLinks(page).nth(2).boundingBox())!;
    await page.mouse.move(target.x + 10, target.y + target.height / 2, { steps: 12 });
    await page.waitForTimeout(400);
    await expect(header(page)).toHaveAttribute("data-menu", /^(hover|focus)$/);
    expect(target.y).toBeGreaterThan(link.y);
  });

  test("hovering a solution shows its picture and moves the highlight", async ({ page }) => {
    await trigger(page).hover();
    await expectOpen(page);
    expect(await activeIndex(panelLinks(page))).toBe(0);
    await panelLinks(page).nth(4).hover();
    expect(await activeIndex(panelLinks(page))).toBe(4);
    const pictures = panel(page).locator("img");
    await expect(pictures.nth(4)).toHaveCSS("opacity", "1");
    await expect(pictures.nth(0)).toHaveCSS("opacity", "0");
    // Over the homepage's dark hero the menu is dark glass, and so is its mark.
    await expect(panelLinks(page).nth(4)).toHaveCSS("background-color", "rgb(82, 60, 42)");
  });

  test("hovered, it opens on the hover's timing, not the keyboard's", async ({ page }) => {
    await trigger(page).hover();
    await expect(header(page)).toHaveAttribute("data-menu", "hover");
    await expect(panel(page).locator("li").last()).toHaveCSS("opacity", "0");
  });

  // Shivanshu, 2026-11-30: Solutions opens its menu and goes nowhere.
  test("a click on Solutions stays on the page, and a second leaves the menu open", async ({
    page,
  }) => {
    await trigger(page).click();
    await expectOpen(page);
    await trigger(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expectOpen(page);
  });

  test("Enter on Solutions after Escape opens it again", async ({ page }) => {
    await trigger(page).focus();
    await page.keyboard.press("Escape");
    await expect(header(page)).not.toHaveAttribute("data-menu");
    await page.keyboard.press("Enter");
    await expect(header(page)).toHaveAttribute("data-menu", "focus");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  });

  test("leaving it closes it", async ({ page }) => {
    await trigger(page).hover();
    await expectOpen(page);
    await page.mouse.move(100, 800);
    await expect(header(page)).not.toHaveAttribute("data-menu");
    await expect(panel(page)).toBeHidden();
  });

  // Shivanshu, 2026-11-15: every solution has its own page, Lighting's included.
  test("a solution opens its page and the menu closes behind it", async ({ page }) => {
    await trigger(page).hover();
    await expectOpen(page);
    await panelLinks(page).nth(1).click();
    await expect(page).toHaveURL(/\/solutions\/lighting$/);
    await expect(header(page)).not.toHaveAttribute("data-menu");
  });

  test("by keyboard: Tab opens it and goes on into the solutions; Escape closes it", async ({
    page,
  }) => {
    await trigger(page).focus();
    await expect(header(page)).toHaveAttribute("data-menu", "focus");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    // Shown at once for the keyboard: the next Tab lands on a visible item.
    await expect(panel(page).locator("li").last()).toHaveCSS("opacity", "1");
    await page.keyboard.press("Tab");
    await expect(panelLinks(page).first()).toBeFocused();
    await expect(panelLinks(page).first()).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(panelLinks(page).nth(1)).toBeFocused();
    expect(await activeIndex(panelLinks(page))).toBe(1);
    await page.keyboard.press("Escape");
    await expect(header(page)).not.toHaveAttribute("data-menu");
    await expect(trigger(page)).toBeFocused();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("shut, it is out of the tab order", async ({ page }) => {
    await trigger(page).focus();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Packages" }).first()).toBeFocused();
  });

  test("under reduced motion it opens at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trigger(page).hover();
    await page.waitForTimeout(100);
    await expect(panel(page).locator("li").last()).toHaveCSS("opacity", "1");
    const height = (await panel(page).boundingBox())!.height;
    expect(height).toBeGreaterThan(300);
  });
});

test.describe("from lg on a touch screen", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the panel is the desktop's");
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: true });

  test("a tap opens it, and a second tap leaves it open on the same page", async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    await trigger(page).tap();
    await expectOpen(page);
    await trigger(page).tap();
    await expect(page).toHaveURL(/\/$/);
    await expectOpen(page);
  });
});

test.describe("from lg without JavaScript", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the panel is the desktop's");
  test.use({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });

  test("the panel opens by CSS under the pointer and under focus", async ({ page }) => {
    await page.goto("/");
    await expect(panel(page)).toBeHidden();
    // The mouse moved by hand, not hover(): with JavaScript off an idle page
    // paints no frames, and hover() waits on frames to judge the target still
    // (about.spec.ts, "without JavaScript").
    const button = (await trigger(page).boundingBox())!;
    await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).locator("li").last()).toHaveCSS("opacity", "1");
    await page.mouse.move(100, 800);
    await expect(panel(page)).toBeHidden();
    await trigger(page).focus();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(panelLinks(page).first()).toBeFocused();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("below lg", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone menu");

  const back = (page: Page) => page.getByRole("button", { name: "Back" });
  const sub = (page: Page) => back(page).locator("..");
  const subLinks = (page: Page) => sub(page).locator("ul a");
  const picture = (page: Page) => sub(page).locator("[data-solutions-media]");

  async function openSolutions(page: Page) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("button", { name: "Close menu" })).toBeVisible();
    // A tap, not click(): click() reports a mouse, whose hover would pick
    // whichever solution lands under it, which a finger never does.
    await trigger(page).tap();
    await expect(header(page)).toHaveAttribute("data-sub", "true");
    await expect(sub(page)).toHaveCSS("opacity", "1");
    expect(await activeIndex(subLinks(page))).toBe(0);
  }

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
  });

  test("tapping Solutions shows the eight in place of the links, without leaving", async ({
    page,
  }) => {
    await openSolutions(page);
    await expect(page).toHaveURL(/\/$/);
    await expect(subLinks(page)).toHaveCount(8);
    await expect(header(page).locator("nav")).toHaveCSS("opacity", "0");
    await expect(back(page)).toBeFocused();
    await expectAccessible(page);
  });

  test("Back's chevron sits on the panel's start edge, with no side padding", async ({ page }) => {
    await openSolutions(page);
    const button = (await back(page).boundingBox())!;
    const chevron = (await back(page).locator("svg").boundingBox())!;
    const inner = (await sub(page).boundingBox())!;
    expect(Math.abs(button.x - inner.x)).toBeLessThan(1);
    expect(Math.abs(chevron.x - button.x)).toBeLessThan(1);
  });

  test("the picture is on top at full width, the eight centred below it", async ({ page }) => {
    await openSolutions(page);
    const pic = (await picture(page).boundingBox())!;
    const list = (await sub(page).locator("ul").boundingBox())!;
    const first = (await subLinks(page).first().boundingBox())!;
    const inner = (await sub(page).boundingBox())!;
    expect(pic.y + pic.height).toBeLessThanOrEqual(list.y + 1);
    expect(Math.abs(pic.width - inner.width)).toBeLessThan(1);
    for (const link of await subLinks(page).all()) {
      const b = (await link.boundingBox())!;
      expect(Math.abs(b.x + b.width / 2 - (inner.x + inner.width / 2))).toBeLessThan(1);
    }
    expect(first.y).toBeGreaterThan(pic.y);
  });

  test("the whole menu stays on the screen", async ({ page }) => {
    await openSolutions(page);
    const bar = (await header(page).boundingBox())!;
    expect(bar.y).toBeGreaterThanOrEqual(0);
  });

  // The base iPhone's screen, and a small Android's. Until 2026-12-20 the list
  // arrived 28px down, with the top half of Back cut off (row 180).
  for (const [width, height] of [
    [402, 681],
    [360, 640],
  ] as const) {
    test(`on a ${width} by ${height} screen, the solutions arrive at their start, Back whole`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openSolutions(page);
      const [scroll, client] = await sub(page).evaluate((el) => [el.scrollHeight, el.clientHeight]);
      expect(scroll, "they all fit, so this proves nothing").toBeGreaterThan(client!);
      expect(await sub(page).evaluate((el) => el.scrollTop)).toBe(0);
      const [button, list] = [(await back(page).boundingBox())!, (await sub(page).boundingBox())!];
      expect(button.y).toBeGreaterThanOrEqual(list.y);
      await expect(back(page)).toBeFocused();
    });
  }

  test("a list left at its foot opens next time at its start", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openSolutions(page);
    // The hand goes to Close before the list moves. On CI's Linux WebKit a
    // tap leaves the emulated mouse where it landed, and the scroll below
    // slid Smart lock under it, which a mouse rightly picks (PR #105,
    // 2026-12-21); an iPhone has no mouse to rest there.
    const close = page.getByRole("button", { name: "Close menu" });
    await close.hover();
    await sub(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await close.click();
    await expect(header(page)).not.toHaveAttribute("data-sub");
    await openSolutions(page);
    expect(await sub(page).evaluate((el) => el.scrollTop)).toBe(0);
    await expect(back(page)).toBeInViewport({ ratio: 1 });
  });

  test("Back slides the links back in and returns focus to Solutions", async ({ page }) => {
    await openSolutions(page);
    await back(page).click();
    await expect(header(page)).not.toHaveAttribute("data-sub");
    await expect(header(page).locator("nav")).toHaveCSS("opacity", "1");
    await expect(trigger(page)).toBeFocused();
  });

  test("swiping the picture moves through the solutions", async ({ page }) => {
    await openSolutions(page);
    const pic = (await picture(page).boundingBox())!;
    const y = pic.y + pic.height / 2;
    const swipe = async (from: number, to: number) => {
      await picture(page).dispatchEvent("pointerdown", {
        pointerType: "touch",
        clientX: from,
        clientY: y,
        isPrimary: true,
      });
      await picture(page).dispatchEvent("pointerup", {
        pointerType: "touch",
        clientX: to,
        clientY: y,
        isPrimary: true,
      });
    };
    await swipe(pic.x + pic.width - 20, pic.x + 20);
    expect(await activeIndex(subLinks(page))).toBe(1);
    await swipe(pic.x + 20, pic.x + pic.width - 20);
    await swipe(pic.x + 20, pic.x + pic.width - 20);
    expect(await activeIndex(subLinks(page))).toBe(7);
    await expect(picture(page).locator("img").nth(7)).toHaveCSS("opacity", "1");
    // A swipe's own click does not navigate.
    await expect(page).toHaveURL(/\/$/);
  });

  // The first solution is cameras, which has its own page since 2026-11-15
  // (Shivanshu): the picture opens the solution showing, as its link does.
  test("a tap on the picture opens the solution showing: cameras, its page", async ({ page }) => {
    await openSolutions(page);
    await picture(page).click();
    await expect(page).toHaveURL(/\/solutions\/cameras$/);
  });

  test("closed on the solutions, the menu opens next time on the links", async ({ page }) => {
    await openSolutions(page);
    await page.getByRole("button", { name: "Close menu" }).click();
    await expect(header(page)).not.toHaveAttribute("data-sub");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(header(page).locator("nav")).toHaveCSS("opacity", "1");
    await expect(trigger(page)).toBeVisible();
  });

  test("the desktop panel never shows", async ({ page }) => {
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(panel(page)).toBeHidden();
  });
});

test.describe("the solutions at 200% zoom @zoom", () => {
  /** The solutions, once the menu has stopped growing: they fade in last. */
  const openAt = async (page: Page, height: number) => {
    await page.setViewportSize({ width: 720, height });
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    await page.getByRole("button", { name: "Open menu" }).click();
    await trigger(page).click();
    await expect(header(page)).toHaveAttribute("data-sub", "true");
    const scroller = page.getByRole("button", { name: "Back" }).locator("..");
    await expect(scroller).toHaveCSS("opacity", "1");
    const bar = (await header(page).boundingBox())!;
    expect(bar.y).toBeGreaterThanOrEqual(0);
    expect(bar.y + bar.height).toBeLessThanOrEqual(height);
    const [scroll, client] = await scroller.evaluate((el) => [el.scrollHeight, el.clientHeight]);
    return { scroller, scroll: scroll!, client: client! };
  };

  // A 1440 by 900 laptop at 200% is a page 720 by 450. This ran at 900 tall
  // until 2026-12-20, where the menu fits whole: it only ever saw the solutions
  // overflow while the menu was still growing, and failed once it was read late.
  test("they scroll inside the menu rather than run off screen", async ({ page }) => {
    const { scroller, scroll, client } = await openAt(page, 450);
    expect(scroll).toBeGreaterThan(client);
    const last = scroller.getByRole("link", { name: "Curtains" });
    await expect(last).not.toBeInViewport();
    await last.focus();
    // Whole, but for the half pixel a scroll may round off.
    await expect(last).toBeInViewport({ ratio: 0.95 });
  });

  test("on a screen with room for them all, none is cut and nothing scrolls", async ({ page }) => {
    const { scroller, scroll, client } = await openAt(page, 900);
    expect(scroll).toBe(client);
    for (const link of await scroller.locator("ul a").all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
    await expect(scroller.locator("ul a")).toHaveCount(8);
  });
});

/**
 * A 1280 by 1024 screen at 400% zoom is a page 320 by 256, where WCAG 1.4.10
 * asks that nothing is lost. Until 2026-12-20 the menu kept 14rem of it for
 * itself: the solutions had 32px, and the links' top was off the screen (row
 * 179).
 */
test.describe("the menu at 400% zoom @zoom", () => {
  test.use({ viewport: { width: 320, height: 256 }, hasTouch: true });

  /** Whole on the screen, with nothing over it: a press on it is its own. */
  const inReach = (link: Locator) =>
    link.evaluate((el) => {
      const { top, bottom, left, right } = el.getBoundingClientRect();
      const clip = el.closest("[data-site-nav]")!.getBoundingClientRect();
      const points = [
        [(left + right) / 2, top + 1],
        [(left + right) / 2, bottom - 1],
        [left + 1, (top + bottom) / 2],
        [right - 1, (top + bottom) / 2],
      ];
      return (
        top >= Math.max(0, clip.top) &&
        bottom <= innerHeight &&
        points.every(([x, y]) => el.contains(document.elementFromPoint(x!, y!)))
      );
    });

  /**
   * A finger drawn up (down, if negative) over the open menu, at most 120px,
   * inside the list. CDP's touch events, the way Playwright's own tap goes:
   * Input.synthesizeScrollGesture moved nothing on CI's Linux Chromium (PR
   * #105, 2026-12-21). Each event's time is set, and the finger rests 100ms
   * before it lifts, so nothing is thrown on past it however busy the runner.
   */
  async function drag(page: Page, by: number) {
    const cdp = await page.context().newCDPSession(page);
    const start = Date.now() / 1000;
    const from = 100 + by / 2;
    const finger = (type: "touchStart" | "touchMove" | "touchEnd", step: number, ms: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: 160, y: from - (by * step) / 6 }],
        timestamp: start + ms / 1000,
      });
    await finger("touchStart", 0, 0);
    for (let step = 1; step <= 6; step += 1) await finger("touchMove", step, step * 16);
    await finger("touchEnd", 6, 6 * 16 + 100);
    await cdp.detach();
  }

  for (const lang of ["en", "ar"] as const) {
    const t = ui(lang);
    const back = (page: Page) => header(page).getByRole("button", { name: t.back });
    const links = (page: Page) => back(page).locator("..").locator("ul a");

    /** The menu on its links, at rest. */
    async function openMenu(page: Page) {
      await withConsentDecided(page);
      await page.goto(lang === "ar" ? "/ar" : "/");
      await expectHydrated(page);
      await page.getByRole("button", { name: t.nav.openMenu }).tap();
      await expect(header(page).locator("nav ul > li").last()).toHaveCSS("opacity", "1");
    }

    /** The solutions have arrived, at their start: Back whole, and in focus. */
    async function expectArrived(page: Page) {
      await expect(back(page).locator("..")).toHaveCSS("opacity", "1");
      await expect(links(page)).toHaveCount(8);
      await expect(back(page)).toBeFocused();
      await expect.poll(() => inReach(back(page))).toBe(true);
    }

    test(`by touch: every link, every solution and Back can be read and pressed (${lang})`, async ({
      page,
    }) => {
      await openMenu(page);
      const top = header(page).locator("nav ul").first().locator("> li > :is(a, button)");
      await expect(top).toHaveCount(4);
      for (const link of await top.all()) {
        await expect.poll(() => inReach(link), await link.innerText()).toBe(true);
      }

      await trigger(page).tap();
      await expectArrived(page);
      // Down the list by the finger alone, noting which can be pressed.
      const reached = new Set<number>();
      for (let pulls = 0; pulls < 8 && reached.size < 8; pulls += 1) {
        for (const [i, link] of (await links(page).all()).entries()) {
          if (await inReach(link)) reached.add(i);
        }
        if (pulls === 0) {
          // Three at once, so the list can be read and not only scrolled, and
          // part of the fourth, so it is seen to go on.
          expect([...reached]).toEqual([0, 1, 2]);
          const fourth = (await links(page).nth(3).boundingBox())!;
          const shown = (await back(page).locator("..").boundingBox())!;
          const peek = shown.y + shown.height - fourth.y;
          expect(peek).toBeGreaterThan(fourth.height * 0.4);
        }
        await drag(page, 60);
      }
      expect([...reached].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);

      for (let pulls = 0; pulls < 3; pulls += 1) await drag(page, -120);
      await expect.poll(() => inReach(back(page))).toBe(true);
      await back(page).tap();
      await expect(header(page)).not.toHaveAttribute("data-sub");
      await expect(header(page).locator("nav")).toHaveCSS("opacity", "1");
      await expect.poll(() => inReach(trigger(page))).toBe(true);
    });

    test(`by keyboard: Tab brings each solution whole into view, and Back again (${lang})`, async ({
      page,
    }) => {
      await openMenu(page);
      await trigger(page).focus();
      await page.keyboard.press("Enter");
      await expectArrived(page);
      for (const link of await links(page).all()) {
        await page.keyboard.press("Tab");
        await expect(link).toBeFocused();
        await expect.poll(() => inReach(link), await link.innerText()).toBe(true);
      }
      for (let i = 0; i < 8; i += 1) await page.keyboard.press("Shift+Tab");
      await expect(back(page)).toBeFocused();
      await expect.poll(() => inReach(back(page))).toBe(true);
      await page.keyboard.press("Enter");
      await expect(trigger(page)).toBeFocused();
      await expect.poll(() => inReach(trigger(page))).toBe(true);
    });

    // A 1440 by 900 laptop at 400%, less the browser's own bars. Here the
    // four links scroll as well, and the solutions must not inherit it.
    test(`on a screen 190 tall, every link is in reach and the solutions arrive at their start (${lang})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 190 });
      await openMenu(page);
      const about = header(page).locator("nav ul > li > a").last();
      await about.focus();
      await expect.poll(() => inReach(about)).toBe(true);
      await trigger(page).focus();
      await expect.poll(() => inReach(trigger(page))).toBe(true);
      await page.keyboard.press("Enter");
      await expectArrived(page);
      await links(page).last().focus();
      await expect.poll(() => inReach(links(page).last())).toBe(true);
      await back(page).focus();
      await page.keyboard.press("Enter");
      await expect(trigger(page)).toBeFocused();
      await expect.poll(() => inReach(trigger(page))).toBe(true);
    });

    test(`nothing scrolls sideways in either view, and axe passes (${lang})`, async ({ page }) => {
      await openMenu(page);
      const sideways = () =>
        header(page).evaluate((el) =>
          [...el.querySelectorAll("*")]
            .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY))
            .map((e) => e.scrollWidth - e.clientWidth),
        );
      expect(Math.max(...(await sideways()))).toBe(0);
      await trigger(page).tap();
      await expectArrived(page);
      expect(Math.max(...(await sideways()))).toBe(0);
      await expectAccessible(page, { include: "[data-site-nav]" });
    });
  }
});
