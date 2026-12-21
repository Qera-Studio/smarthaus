import { expectAccessible, expectHydrated, expectNoHorizontalOverflow } from "./checks";
import { expect, test, type Page } from "./fixtures";
import { SITE_SETTINGS } from "../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../sanity/seed/solutions";

/**
 * "Works with", under every solution page's hero (Shivanshu, 2026-11-16),
 * drawn. The geometry is CSS, so where things land can only be checked in a
 * real engine: the middle square at the left edge, only the pairs as tabs in
 * a column beside it, each wire square-cornered with one turn at most, the
 * whole symmetrical about the middle, the link at each card's bottom left,
 * nothing wider than a 360px screen. Then what a keyboard and the pause
 * button do, and what reduced motion leaves out.
 */

const SECTION = 'section[aria-labelledby="works-with"]';
const section = (page: Page) => page.locator(SECTION);
const label = (id: string) => SITE_SETTINGS.solutionsMenu.items.find((i) => i.id === id)!.label;

const BRONZE = "rgb(176, 128, 79)"; // brown-400, the lit wire
const WALNUT = "rgb(82, 60, 42)"; // brown-700, the track
const LINEN = "rgb(240, 233, 221)"; // brown-100

/** The middle, the tabs, the wires and the column, as drawn. */
async function drawing(page: Page) {
  return section(page).evaluate((el) => {
    const box = (n: Element) => {
      const r = n.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        w: r.width,
        h: r.height,
      };
    };
    // The middle is a label: the first icon's box.
    const centre = el.querySelector("[data-icon]")!.parentElement!;
    const tabs = [...el.querySelectorAll("li [data-node]")];
    const wires = [...el.querySelectorAll("[aria-hidden='true'] > [data-slot]")].map((w) => {
      const style = getComputedStyle(w);
      return {
        slot: w.getAttribute("data-slot"),
        ...box(w),
        sides: (["Top", "Right", "Bottom", "Left"] as const).filter(
          (side) => style[`border${side}Width`] !== "0px",
        ),
        scale: style.scale,
      };
    });
    return {
      centre: { ...box(centre), radius: getComputedStyle(centre).borderRadius },
      tabs: tabs.map((t) => ({
        ...box(t),
        radius: getComputedStyle(t).borderRadius,
        label: box(t.lastElementChild!),
      })),
      column: box(tabs[0]!.closest("ul")!),
      wires,
      headerLeft: box(el.firstElementChild!).left,
    };
  });
}

for (const [slug, page] of Object.entries(SOLUTION_PAGES)) {
  const pairs = page.worksWith.pairs;

  test.describe(`works with: /solutions/${slug}`, () => {
    test.beforeEach(async ({ page: browser }) => {
      await browser.goto(`/solutions/${slug}`);
    });

    test("sits directly under the hero, its heading the page's, with nothing above it", async ({
      page: browser,
    }) => {
      const order = await browser.evaluate((selector) => {
        const hero = document.querySelector('section[aria-labelledby="solution-title"]')!;
        const own = document.querySelector(selector)!;
        const next = [...document.querySelectorAll("main section")];
        return {
          after: next[next.indexOf(hero) + 1] === own,
          gap: Math.round(own.getBoundingClientRect().top - hero.getBoundingClientRect().bottom),
          first: own.querySelector("h2")!.previousElementSibling === null,
        };
      }, SECTION);
      // From lg the band meets the hero's picture, a pixel of it under the
      // picture's last row; below lg it stands 64px under the hero's words.
      const gap = browser.viewportSize()!.width >= 1024 ? -1 : 64;
      expect(order).toEqual({ after: true, gap, first: true });
      await expect(section(browser).locator("h2")).toHaveText(page.worksWith.heading);
    });

    // Shivanshu, 2026-12-21: no light strip between the picture and the band.
    // A pixel of the band lies under the picture. 1645 is the width he saw it at.
    test("starts where the hero ends, on its picture from lg and 64px under its words below", async ({
      page: browser,
      isMobile,
    }) => {
      const ends = isMobile ? "[data-solution-copy]" : "[data-solution-picture]";
      for (const width of isMobile ? [0] : [1024, 1440, 1645]) {
        if (width) await browser.setViewportSize({ width, height: 900 });
        const gap = await browser.evaluate(
          ([band, end]) =>
            document.querySelector(band!)!.getBoundingClientRect().top -
            document.querySelector(end!)!.getBoundingClientRect().bottom,
          [SECTION, ends],
        );
        expect(gap, `at ${width || "a phone's"} px`).toBeCloseTo(isMobile ? 64 : -1, 1);
      }
    });

    test("draws its own solution as a square at the left edge, and only its pairs as tabs", async ({
      page: browser,
    }) => {
      await expect(section(browser).locator("[data-icon]").first().locator("..")).toHaveText(
        label(slug),
      );
      await expect(section(browser).locator("li [data-node]")).toHaveText(
        pairs.map((p) => label(p.with)),
      );
      const { centre, headerLeft } = await drawing(browser);
      expect(Math.abs(centre.w - centre.h)).toBeLessThan(0.5);
      expect(centre.radius).toBe("0px");
      expect(Math.abs(centre.left - headerLeft)).toBeLessThan(1);
    });

    test("stacks the tabs in one column, sharp, equal and evenly spaced, centred on the middle", async ({
      page: browser,
    }) => {
      const { centre, tabs, column } = await drawing(browser);
      for (const t of tabs) {
        expect(t.radius).toBe("0px");
        expect(Math.abs(t.left - tabs[0]!.left)).toBeLessThan(0.5);
        expect(Math.abs(t.w - tabs[0]!.w)).toBeLessThan(0.5);
        expect(Math.abs(t.h - tabs[0]!.h)).toBeLessThan(0.5);
        expect(t.w).toBeGreaterThan(t.h);
        // The name fits its tab.
        expect(t.label.right).toBeLessThanOrEqual(t.right + 0.5);
      }
      const mid = (b: { top: number; bottom: number }) => (b.top + b.bottom) / 2;
      expect(Math.abs(mid(centre) - mid(column))).toBeLessThan(0.5);
      // Symmetrical: the first and last as far above and below the middle.
      expect(
        Math.abs(mid(centre) - mid(tabs[0]!) - (mid(tabs.at(-1)!) - mid(centre))),
      ).toBeLessThan(0.5);
      expect(tabs[0]!.left).toBeGreaterThan(centre.right);
    });

    test("wires each tab to the middle with one turn at most, the two outer wires mirror images", async ({
      page: browser,
    }) => {
      const { centre, tabs, wires } = await drawing(browser);
      expect(wires.map((w) => w.slot)).toEqual(["top", "middle", "bottom"].slice(0, pairs.length));
      const midX = (centre.left + centre.right) / 2;
      const midY = (centre.top + centre.bottom) / 2;
      const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1);
      for (const [i, wire] of wires.entries()) {
        const tab = tabs[i]!;
        const tabMid = (tab.top + tab.bottom) / 2;
        // Every wire ends at its tab's edge.
        near(wire.right, tab.left);
        if (wire.slot === "middle") {
          // Straight across: no turn.
          expect(wire.sides).toEqual(["Top"]);
          near(wire.left, centre.right);
          near((wire.top + wire.bottom) / 2, midY);
          near((wire.top + wire.bottom) / 2, tabMid);
        } else {
          // Up or down out of the middle's centre, then one turn across.
          expect(wire.sides).toEqual(["Top", "Left"]);
          near(wire.left + 1, midX);
          if (wire.slot === "top") {
            near(wire.top + 1, tabMid);
            near(wire.bottom, centre.top);
            expect(wire.scale).toBe("none");
          } else {
            near(wire.bottom - 1, tabMid);
            near(wire.top, centre.bottom);
            expect(wire.scale).toBe("1 -1");
          }
        }
      }
      const [top, , bottom] = wires;
      near(top!.left, bottom!.left);
      near(top!.w, bottom!.w);
      near(top!.h, bottom!.h);
      near(midY - top!.top, bottom!.bottom - midY);
    });

    test("keeps the page inside the screen", async ({ page: browser }) => {
      await expectNoHorizontalOverflow(browser);
    });

    test("opens on its first pair, and a pick changes the card without moving the page", async ({
      page: browser,
    }) => {
      await expectHydrated(browser);
      const shown = section(browser).locator("[data-shown]");
      await expect(shown.locator("h3")).toHaveText(pairs[0]!.title);
      const panel = shown.locator("..");
      const before = (await panel.boundingBox())!.height;
      const other = pairs.at(-1)!;
      await section(browser)
        .getByRole("button", { name: `${label(other.with)}, works with ${label(slug)}` })
        .click();
      await expect(shown.locator("h3")).toHaveText(other.title);
      expect((await panel.boundingBox())!.height).toBe(before);
    });

    // Shivanshu, 2026-11-16: "the cta always stays pinned to the bottom left
    // of the card, irrespective of the content".
    test("pins each card's link to the card's bottom left, clear of the pause button", async ({
      page: browser,
    }) => {
      await expectHydrated(browser);
      const places = [];
      for (const pair of pairs) {
        await section(browser)
          .getByRole("button", { name: `${label(pair.with)}, works with ${label(slug)}` })
          .click();
        await expect(section(browser).locator("[data-shown]")).toHaveAttribute(
          "data-panel",
          pair.with,
        );
        places.push(
          await section(browser).evaluate((el) => {
            const card = el.querySelector("[data-shown]")!;
            const panel = card.parentElement!;
            const style = getComputedStyle(panel);
            const p = panel.getBoundingClientRect();
            const link = card.querySelector("a")!.getBoundingClientRect();
            const hold = el
              .querySelector('[aria-label="Pause the animation"]')
              ?.getBoundingClientRect();
            return {
              left: Math.round(
                link.left -
                  p.left -
                  parseFloat(style.borderLeftWidth) -
                  parseFloat(style.paddingLeft),
              ),
              bottom: Math.round(
                p.bottom -
                  parseFloat(style.borderBottomWidth) -
                  parseFloat(style.paddingBottom) -
                  link.bottom,
              ),
              // On the page, not the screen: each click scrolls its tab into view.
              x: Math.round(link.left + scrollX),
              y: Math.round(link.bottom + scrollY),
              clear: !hold || hold.left >= link.right || hold.top >= link.bottom,
            };
          }),
        );
      }
      for (const place of places) {
        expect(place).toMatchObject({ left: 0, bottom: 0, clear: true });
        expect([place.x, place.y]).toEqual([places[0]!.x, places[0]!.y]);
      }
    });
  });
}

test.describe("works with: the keyboard", () => {
  // The middle is a label since 2026-12-19, so Tab lands on the first tab.
  test("Tab reaches the first tab, the arrows walk down the tabs, Enter picks", async ({
    page,
  }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page)
      .locator("h2")
      .evaluate((h2: HTMLElement) => {
        h2.tabIndex = -1;
        h2.focus();
      });
    await page.keyboard.press("Tab");
    const first = section(page).getByRole("button", { name: "Smart lock, works with Cameras" });
    await expect(first).toBeFocused();
    await expect(section(page).getByRole("button", { name: "Cameras", exact: true })).toHaveCount(
      0,
    );
    await page.keyboard.press("ArrowDown");
    const second = section(page).getByRole("button", { name: "Garage, works with Cameras" });
    await expect(second).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await expect(second).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(section(page).locator("[data-shown] h3")).toHaveText(
      SOLUTION_PAGES.cameras!.worksWith.pairs[1]!.title,
    );
  });
});

test.describe("works with: motion", () => {
  const bars = (page: Page) =>
    section(page).evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => ({
          name: ((a as CSSAnimation).animationName ?? "").replace(/^.*works-/, ""),
          state: a.playState,
          slot: ((a.effect as KeyframeEffect).target as Element)
            .closest("[data-slot]")
            ?.getAttribute("data-slot"),
        }))
        .filter((a) => ["rise", "run", "fill", "glow"].includes(a.name))
        .sort((x, y) => x.name.localeCompare(y.name)),
    );

  // Shivanshu, 2026-11-16: the line itself a glowing progress bar, its glow
  // growing as it reaches the tab.
  test("fills the picked tab's wire with a glowing bar, up and across, and the pause button holds it", async ({
    page,
  }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page).scrollIntoViewIfNeeded();
    const on = (state: string) => [
      { name: "glow", state, slot: "top" },
      { name: "rise", state, slot: "top" },
      { name: "run", state, slot: "top" },
    ];
    await expect.poll(() => bars(page)).toEqual(on("running"));
    await section(page).getByRole("button", { name: "Pause the animation" }).click();
    await expect.poll(() => bars(page)).toEqual(on("paused"));
  });

  // Shivanshu, 2026-12-21: the middle at half its size, 64px from 128.
  test("halves the middle, 48px below md and 64 from it, its icon centred and its name read, not shown", async ({
    page,
  }) => {
    await page.goto("/solutions/cameras");
    const centre = section(page).locator("[data-icon]").first().locator("..");
    const box = (await centre.boundingBox())!;
    const wide = page.viewportSize()!.width >= 768;
    expect([box.width, box.height]).toEqual(wide ? [64, 64] : [48, 48]);
    const icon = (await centre.locator("[data-icon]").boundingBox())!;
    expect(icon.width).toBe(wide ? 32 : 24);
    expect(Math.abs(icon.x + icon.width / 2 - (box.x + box.width / 2))).toBeLessThan(0.5);
    expect(Math.abs(icon.y + icon.height / 2 - (box.y + box.height / 2))).toBeLessThan(0.5);
    const name = centre.locator("span").last();
    await expect(name).toHaveText(label("cameras"));
    expect((await name.boundingBox())!.width).toBeLessThanOrEqual(1);
  });

  // Shivanshu, 2026-12-21: about 600px.
  test("runs the line under the heading about 600px wide", async ({ page }) => {
    await page.goto("/solutions/cameras");
    const line = section(page).locator("h2 + p");
    await expect(line).toHaveCSS("max-width", "600px");
    expect((await line.boundingBox())!.width).toBeLessThanOrEqual(600);
  });

  // Shivanshu, 2026-12-21: no border, 2px smaller, 70% until a pointer is on it.
  test("draws the pause button with no line, its glyph 18px at 70%, full under a pointer or focus", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    const pause = section(page).getByRole("button", { name: "Pause the animation" });
    await pause.scrollIntoViewIfNeeded();
    await expect(pause).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    await expect(pause).toHaveCSS("opacity", "0.7");
    expect(await pause.boundingBox()).toMatchObject({ width: 40, height: 40 });
    expect(await pause.locator("svg:visible").boundingBox()).toMatchObject({
      width: 18,
      height: 18,
    });
    if (!isMobile) {
      await pause.hover();
      await expect(pause).toHaveCSS("opacity", "1");
      await page.mouse.move(0, 0);
      await expect(pause).toHaveCSS("opacity", "0.7");
    }
    await pause.focus();
    await expect(pause).toHaveCSS("opacity", "1");
    await expect(pause).toHaveCSS("outline-style", "solid");
  });

  test("moves the bar down the column with the card, straight across the middle wire", async ({
    page,
  }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page).scrollIntoViewIfNeeded();
    await expect.poll(async () => (await bars(page)).length).toBe(3);
    // Run the timer out rather than wait for it.
    await section(page).evaluate((el) => {
      for (const a of el.getAnimations({ subtree: true })) {
        if ((a as CSSAnimation).animationName.endsWith("works-timer")) a.finish();
      }
    });
    await expect(section(page).locator("[data-shown]")).toHaveAttribute("data-panel", "garage");
    await expect
      .poll(() => bars(page))
      .toEqual([
        { name: "fill", state: "running", slot: "middle" },
        { name: "glow", state: "running", slot: "middle" },
      ]);
  });

  test("lights the picked wire end to end once a tab is picked, and moves nothing", async ({
    page,
  }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page).getByRole("button", { name: "Lighting, works with Cameras" }).click();
    const colours = await section(page).evaluate((el) =>
      [...el.querySelectorAll("[aria-hidden='true'] > [data-slot]")].map(
        (w) => getComputedStyle(w).borderTopColor,
      ),
    );
    expect(colours).toEqual([WALNUT, WALNUT, BRONZE]);
    expect(await bars(page)).toEqual([]);
  });

  test("moves no dot and lights no halo any more", async ({ page }) => {
    await page.goto("/solutions/cameras");
    const old = await section(page).evaluate(
      (el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => /pulse|arrive/.test((a as CSSAnimation).animationName ?? "")).length,
    );
    expect(old).toBe(0);
  });

  test("starts nothing under reduced motion, shows no pause button, and lights the first pair's wire", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page).scrollIntoViewIfNeeded();
    await expect(section(page).getByRole("button", { name: "Pause the animation" })).toHaveCount(0);
    const running = await section(page).evaluate(
      (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
    );
    expect(running).toBe(0);
    await expect(section(page).locator("[data-slot='top'][data-lit]")).toHaveCSS(
      "border-top-color",
      BRONZE,
    );
  });
});

// Shivanshu, 2026-11-16: the section dark, every box lit as the middle is,
// square, with no ring, glow or dot. No card for the middle (2026-12-19).
test.describe("works with: the dark section", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/solutions/cameras");
  });

  test("runs dark from one edge of the screen to the other, its content in the column", async ({
    page,
  }) => {
    const box = await section(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        width: document.documentElement.clientWidth,
        ground: getComputedStyle(el).backgroundColor,
        headerLeft: el.firstElementChild!.getBoundingClientRect().left,
        columnLeft: document
          .querySelector('section[aria-labelledby="solution-features"] h2')!
          .getBoundingClientRect().left,
      };
    });
    expect(box.left).toBe(0);
    expect(Math.round(box.right)).toBe(box.width);
    expect(box.ground).toBe("rgb(10, 8, 7)");
    expect(Math.round(box.headerLeft)).toBe(Math.round(box.columnLeft));
  });

  test("lights every tab exactly as the middle, and puts no ring, glow or dot on any, picked or not", async ({
    page,
  }) => {
    await expectHydrated(page);
    // A tab picked by hand, and the middle not.
    await section(page).getByRole("button", { name: "Garage, works with Cameras" }).click();
    await section(page).locator("h2").click();
    await page.mouse.move(0, 0);
    const looks = await section(page).evaluate((el) =>
      [el.querySelector("[data-icon]")!.parentElement!, ...el.querySelectorAll("[data-node]")].map(
        (n) => {
          const style = getComputedStyle(n);
          return {
            ground: style.backgroundColor,
            ink: style.color,
            shadow: style.boxShadow,
            border: style.borderTopWidth,
            before: getComputedStyle(n, "::before").content,
            after: getComputedStyle(n, "::after").content,
            children: [...n.children].map((c) => getComputedStyle(c).boxShadow),
          };
        },
      ),
    );
    expect(looks).toHaveLength(4);
    for (const look of looks) {
      expect(look).toEqual({
        ground: LINEN,
        ink: looks[0]!.ink,
        shadow: "none",
        border: "0px",
        before: "none",
        after: "none",
        children: ["none", "none"],
      });
    }
  });

  test("gives the page's own solution no card, and opens on the first pair", async ({ page }) => {
    await expectHydrated(page);
    await expect(section(page).locator('[data-panel="cameras"]')).toHaveCount(0);
    await expect(section(page).locator("[data-shown]")).toHaveAttribute("data-panel", "smart-lock");
  });
});

test.describe("works with: what a reader can see", () => {
  test("draws every icon at 3:1 or better on its box (WCAG 1.4.11)", async ({ page }) => {
    await page.goto("/solutions/cameras");
    const ratios = await section(page).evaluate((el) => {
      const luminance = (rgb: string) => {
        const [r, g, b] = rgb
          .match(/\d+/g)!
          .slice(0, 3)
          .map((v) => {
            const c = Number(v) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      return [...el.querySelectorAll("[data-icon]")].map((icon) => {
        const ink = luminance(getComputedStyle(icon).backgroundColor);
        const ground = luminance(getComputedStyle(icon.parentElement!).backgroundColor);
        const [hi, lo] = ink > ground ? [ink, ground] : [ground, ink];
        return (hi + 0.05) / (lo + 0.05);
      });
    });
    expect(ratios).toHaveLength(4);
    for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(3);
  });

  test("passes axe cycling, paused, and with a pair picked", async ({ page }) => {
    await page.goto("/solutions/cameras");
    await expectHydrated(page);
    await section(page).scrollIntoViewIfNeeded();
    const include = { include: SECTION };
    // The cycle is one finite animation after another, so waiting for it to
    // end passed only when the scan beat it to the start (2026-12-19). It runs
    // before the scan and still after it, so the scan read it running.
    const running = section(page).locator("[data-running]");
    await expect(running).toBeAttached();
    await expectAccessible(page, { ...include, cycle: "works-" });
    await expect(running).toBeAttached();
    await section(page).getByRole("button", { name: "Pause the animation" }).click();
    await expectAccessible(page, include);
    await section(page).getByRole("button", { name: "Garage, works with Cameras" }).click();
    await expectAccessible(page, include);
  });

  test("puts no inline style in the server's HTML: the strict CSP twin would report it", async ({
    request,
  }) => {
    const html = await (await request.get("/solutions/cameras")).text();
    const own = html.slice(html.indexOf('aria-labelledby="works-with"'));
    const block = own.slice(0, own.indexOf("</section>"));
    expect(block).not.toMatch(/\sstyle="/);
  });
});
