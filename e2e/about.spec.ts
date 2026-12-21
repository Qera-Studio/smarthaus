import type { Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectFaqButton,
  expectHydrated,
  expectLegible,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  wordsOnPicture,
} from "./checks";

/**
 * /about: its opening, the approach, the mission and the vision on their
 * photograph, then the values. What only a browser shows: that the photograph
 * moves with the scroll (and does not under reduced motion), that the two
 * statements sit at its foot with a rule between them, and that the values open
 * one at a time by click, keyboard and, on a mouse, hover.
 */

const region = (page: Page, name: string) => page.getByRole("region", { name });
const rows = (page: Page) => region(page, "Values").locator("details");
const openCount = (page: Page) =>
  rows(page).evaluateAll((all) => all.filter((el) => (el as HTMLDetailsElement).open).length);

test.beforeEach(async ({ page }) => {
  await page.goto("/about");
});

test("sets out every section in order, ending on the FAQ", async ({ page }) => {
  const order = await page
    .locator("main section")
    .evaluateAll((all) => all.map((el) => el.getAttribute("aria-labelledby")));
  expect(order).toEqual([
    "about-title",
    "approach",
    "mission",
    "vision",
    "values",
    "contact-card",
    "about-faqs",
  ]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "One team for everything that runs your home",
  );
});

// The layer's vertical offset inside its frame, in px, read two frames after
// any scroll so the scroll-driven style has caught up: read straight after a
// jump it was sometimes the old position (iPhone 17 on CI, 2026-10-07).
const shift = async (page: Page, which: "mission" | "opening") => {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return page.locator(`[data-parallax="${which}"]`).evaluate((el) => {
    const frame = el.parentElement!.getBoundingClientRect();
    return el.getBoundingClientRect().top - frame.top;
  });
};

test("drifts the mission photograph as it passes", async ({ page }) => {
  const media = page.locator("[data-about-mission-media]");
  await media.evaluate((el) => el.scrollIntoView({ block: "end" }));
  const before = await shift(page, "mission");
  await page.evaluate(() => window.scrollBy(0, 300));
  await expect.poll(async () => (await shift(page, "mission")) - before).toBeGreaterThanOrEqual(20);
});

// Shivanshu, 2026-12-21: the opening's picture slides down through its frame,
// from the page's top until it has left.
test("drifts the opening's picture as the page scrolls, down through its frame", async ({
  page,
}) => {
  const moves = [];
  for (const top of [0, 150, 300]) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
    moves.push(await shift(page, "opening"));
  }
  expect(moves[0]!).toBeLessThan(0);
  expect(moves[1]! - moves[0]!).toBeGreaterThan(8);
  expect(moves[2]! - moves[1]!).toBeGreaterThan(8);
});

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the opening's picture stands still, at its frame's own size", async ({ page }) => {
    const box = () =>
      page.locator('[data-parallax="opening"]').evaluate((el) => {
        const [img, frame] = [el, el.parentElement!].map((it) => it.getBoundingClientRect());
        return [img!.top - frame!.top, img!.height - frame!.height];
      });
    expect(await box()).toEqual([0, 0]);
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    expect(await box()).toEqual([0, 0]);
  });

  test("keeps the photograph still", async ({ page }) => {
    const names = () =>
      page
        .locator("[data-parallax]")
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).animationName));
    expect(await names()).toEqual(["none", "none"]);
    await page.locator("[data-about-mission-media]").scrollIntoViewIfNeeded();
    const before = await shift(page, "mission");
    await page.evaluate(() => window.scrollBy(0, 300));
    expect(await shift(page, "mission")).toBe(before);
  });
});

// At 1920 the photograph stands 1440px wide in a taller screen (2026-12-21).
for (const [size, which] of [
  [null, "mission"],
  [{ width: 1920, height: 1080 }, "mission"],
  [null, "opening"],
  [{ width: 1920, height: 1080 }, "opening"],
] as const) {
  test(`keeps the ${which} photograph's edge out of sight while it travels${size ? ", at 1920 too" : ""}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile && size !== null, "a phone has its own width");
    if (size) await page.setViewportSize(size);
    // Its whole pass, from its head at the screen's foot to its foot at the
    // screen's head: the layer overhangs its frame at every step of it.
    for (let step = 0; step <= 10; step += 1) {
      const layers = page.locator(`[data-parallax="${which}"]`);
      const covered = await layers.evaluateAll(async (all, part) => {
        const frame = all[0]!.parentElement!;
        const { top, height } = frame.getBoundingClientRect();
        const from = scrollY + top - innerHeight;
        scrollTo({ top: from + part * (innerHeight + height), behavior: "instant" });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return all.map((el) => {
          const [edge, layer] = [frame, el].map((it) => it.getBoundingClientRect());
          return (
            layer!.top <= edge!.top + 0.5 &&
            layer!.bottom >= edge!.bottom - 0.5 &&
            layer!.left <= edge!.left + 0.5 &&
            layer!.right >= edge!.right - 0.5
          );
        });
      }, step / 10);
      expect(covered, `${step} tenths of the way`).toEqual([true]);
    }
  });
}

test.describe("mission and vision", () => {
  const dark = (page: Page) => page.locator("[data-about-dark]");

  // Edge to edge up to 1440px and no wider: past that the photograph stands in
  // the middle, the page's own ground on both sides (Shivanshu, 2026-12-21, in
  // place of the whole screen at every width). At 1470 the page's gutter is
  // part of the way from its 24px to nothing.
  for (const path of ["/about", "/ar/about"]) {
    test(`${path}: runs the screen's width up to 1440px, and stands centred past it`, async ({
      page,
      isMobile,
    }) => {
      await page.goto(path);
      for (const at of isMobile ? [null] : [1920, 1470, 1440, 1024]) {
        if (at) await page.setViewportSize({ width: at, height: 900 });
        const { left, right, vw, beside } = await dark(page).evaluate((el) => {
          el.scrollIntoView({ block: "center", behavior: "instant" });
          const { left, right } = el.getBoundingClientRect();
          const vw = document.documentElement.clientWidth;
          const beside = [left / 2, (right + vw) / 2].map((x) => {
            const ground = document.elementFromPoint(Math.min(x, vw - 1), innerHeight / 2)!;
            return [ground.tagName, getComputedStyle(ground).backgroundColor];
          });
          return { left, right, vw, beside };
        });
        expect(right - left, `at ${vw}px`).toBeCloseTo(Math.min(vw, 1440), 1);
        expect(left, `at ${vw}px`).toBeCloseTo(vw - right, 1);
        const canvas = ["HTML", "rgb(248, 245, 240)"];
        if (vw > 1440) expect(beside, `at ${vw}px`).toEqual([canvas, canvas]);
        await expectNoHorizontalOverflow(page);
      }
    });

    // contrast.test.ts holds the words over a picture as light as white. This is
    // the photograph itself, under the letters, from one end of its travel to
    // the other.
    test(`${path}: every word holds its contrast on the photograph at 1920`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "the desktop's; no phone shows the band whole on one screen");
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto(path);
      const photo = dark(page).locator("img");
      await photo.evaluate(async (el: HTMLImageElement) => {
        el.loading = "eager";
        await el.decode();
        scrollTo({
          top: scrollY + el.closest("[data-about-dark]")!.getBoundingClientRect().top,
          behavior: "instant",
        });
      });
      const read = await wordsOnPicture(page, dark(page), "h2, p");
      for (const travel of [-10, 0, 10]) {
        await page.locator('[data-parallax="mission"]').evaluate((el, travel) => {
          el.style.animation = "none";
          el.style.translate = `0 ${travel}%`;
        }, travel);
        expectLegible(await read(), `the photograph ${travel}% down its travel`);
      }
    });
  }

  // Both float on the photograph, pinned to its foot (Shivanshu, 2026-12-19),
  // in place of a block of their own under it. The veil is what keeps the words
  // legible: contrast.test.ts holds them over a picture as light as white.
  test("pins the two to the foot of the photograph, 48px from its edge", async ({ page }) => {
    const { gap, band, photo } = await dark(page).evaluate((el) => {
      const last = [...el.querySelectorAll("p")].at(-1)!.getBoundingClientRect();
      const band = el.getBoundingClientRect();
      const photo = el.querySelector("[data-about-mission-media]")!.getBoundingClientRect();
      return { gap: band.bottom - last.bottom, band: band.toJSON(), photo: photo.toJSON() };
    });
    expect(gap).toBeCloseTo(48, 0);
    // The photograph is the whole band's ground, so no block shows below it.
    expect(photo).toEqual(band);
  });

  test("fills a screen at least, with the photograph clear above the words", async ({ page }) => {
    const { height, clear, vh, veil } = await dark(page).evaluate((el) => {
      const band = el.getBoundingClientRect();
      return {
        height: band.height,
        clear: el.querySelector("h2")!.getBoundingClientRect().top - band.top,
        vh: window.innerHeight,
        veil: getComputedStyle(el.querySelector("[data-about-mission-media]")!, "::after")
          .backgroundColor,
      };
    });
    expect(height).toBeGreaterThanOrEqual(vh - 1);
    expect(clear).toBeGreaterThanOrEqual(vh * 0.4 - 1);
    expect(veil).toBe("rgba(20, 17, 14, 0.7)");
  });

  test("rules a line between the two, across both columns", async ({ page }) => {
    const mission = (await region(page, "Mission").boundingBox())!;
    const { top, width, colour, left, right } = await region(page, "Vision").evaluate((el) => {
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        top: box.top + window.scrollY,
        left: box.left,
        right: box.right,
        width: style.borderTopWidth,
        colour: style.borderTopColor,
      };
    });
    expect([width, colour]).toEqual(["1px", "rgba(240, 233, 221, 0.3)"]);
    // One column of words on both sides of it, and the same room above and below.
    expect([left, right]).toEqual([mission.x, mission.x + mission.width]);
    const heading = (await region(page, "Vision").locator("h2").boundingBox())!;
    const scrolled = await page.evaluate(() => window.scrollY);
    const above = top - (mission.y + scrolled + mission.height);
    const below = heading.y + scrolled - top;
    expect(Math.abs(above - below)).toBeLessThanOrEqual(1.5);
    await expect(region(page, "Mission")).toHaveCSS("border-top-width", "0px");
  });

  test("sets each lead in brown-100 and each body at 85% of it", async ({ page }) => {
    for (const name of ["Mission", "Vision"]) {
      const colours = await region(page, name)
        .locator("p")
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).color));
      expect(colours, name).toEqual(["rgb(240, 233, 221)", "rgba(240, 233, 221, 0.85)"]);
    }
  });

  test("keeps every word inside its own statement, and the two apart", async ({ page }) => {
    const [mission, vision] = await Promise.all(
      ["Mission", "Vision"].map((name) =>
        region(page, name).evaluate((el) => {
          const box = el.getBoundingClientRect();
          const words = [...el.querySelectorAll("h2, p")].map((p) => p.getBoundingClientRect());
          return {
            box: box.toJSON() as DOMRect,
            inside: words.every(
              (w) =>
                w.top >= box.top - 0.5 &&
                w.bottom <= box.bottom + 0.5 &&
                w.left >= box.left - 0.5 &&
                w.right <= box.right + 0.5,
            ),
          };
        }),
      ),
    );
    expect([mission!.inside, vision!.inside]).toEqual([true, true]);
    expect(vision!.box.top).toBeGreaterThan(mission!.box.bottom);
  });
});

test.describe("mission and vision in forced colours @forced-colors", () => {
  test("keep their own light words, since the photograph keeps its own", async ({ page }) => {
    await page.goto("/about");
    for (const name of ["Mission", "Vision"])
      await expect(region(page, name).locator("p").first()).toHaveCSS(
        "color",
        "rgb(240, 233, 221)",
      );
    await expect(region(page, "Vision")).toHaveCSS("border-top-width", "1px");
  });
});

test.describe("in Arabic", () => {
  test("reads the opening, the mission and the vision, right to left", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/ar/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("فريق واحد لكل ما يُشغّل منزلك");
    for (const name of ["رسالتنا", "رؤيتنا"]) {
      const section = region(page, name);
      const heading = (await section.locator("h2").boundingBox())!;
      const words = (await section.locator("h2 + div").boundingBox())!;
      if (isMobile) expect(words.y).toBeGreaterThan(heading.y);
      else expect(heading.x, name).toBeGreaterThan(words.x + words.width);
    }
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page, { include: "[data-about-dark]" });
  });
});

test.describe("approach", () => {
  const cards = (page: Page) => region(page, "How we work").getByRole("listitem");
  const boxes = (page: Page) =>
    cards(page).evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    );

  test("sets six cards three across from lg, every one the same size", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "One column on a phone; its own test below.");
    const all = await boxes(page);
    expect(all).toHaveLength(6);
    const tops = [...new Set(all.map((box) => Math.round(box.top)))];
    expect(tops).toHaveLength(2);
    for (const box of all) {
      expect(box.width).toBeCloseTo(all[0]!.width, 0);
      expect(box.height).toBeCloseTo(all[0]!.height, 0);
    }
  });

  test("stacks the cards in one column on a phone", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phones only.");
    const all = await boxes(page);
    for (const box of all) expect(box.left).toBeCloseTo(all[0]!.left, 0);
  });

  test("keeps every card's words inside it", async ({ page }) => {
    const overflowing = await cards(page).evaluateAll((all) =>
      all.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent),
    );
    expect(overflowing).toEqual([]);
  });

  test("draws each card on the tint with a thin border, square", async ({ page }) => {
    const styles = await cards(page).evaluateAll((all) =>
      all.map((el) => {
        const style = getComputedStyle(el);
        return [style.backgroundColor, style.borderTopWidth, style.borderTopLeftRadius];
      }),
    );
    for (const style of styles) expect(style).toEqual(["rgba(216, 199, 172, 0.5)", "1px", "0px"]);
  });

  // The feature cards' (Shivanshu, 2026-12-21, in place of 16px in brown-700):
  // contrast.test.ts holds it on the tint.
  test("sets each card's text at 14px, in the title's own ink at 80%", async ({ page }) => {
    const words = await cards(page).evaluateAll((all) =>
      all.map((el) => {
        const [title, body] = ["h3", "p"].map((it) => getComputedStyle(el.querySelector(it)!));
        return [title!.opacity, body!.fontSize, body!.opacity, body!.color === title!.color];
      }),
    );
    expect(words).toHaveLength(6);
    for (const card of words) expect(card).toEqual(["1", "14px", "0.8", true]);
  });

  test("loads every icon", async ({ page }) => {
    const icons = region(page, "How we work").locator("img");
    await expect(icons).toHaveCount(6);
    for (const icon of await icons.all()) {
      await icon.scrollIntoViewIfNeeded();
      await expect
        .poll(() => icon.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
  });

  // Built like the solution pages' feature cards (Shivanshu, 2026-12-21), in
  // place of the icon, the title and the words read down from the top together
  // (2026-12-12): the icon in its square at the top start corner, mirrored in
  // Arabic, and the title and its words pinned to the foot.
  for (const path of ["/about", "/ar/about"]) {
    test(`${path}: an icon in a square at the head of each card, its words at the foot`, async ({
      page,
      isMobile,
    }) => {
      await page.goto(path);
      for (const at of isMobile ? [null] : [1920, 1440, 1024, 900]) {
        if (at) await page.setViewportSize({ width: at, height: 900 });
        const all = await page.locator("[data-about-approach] li").evaluateAll((all) => {
          const rtl = document.documentElement.dir === "rtl";
          return all.map((el) => {
            const box = (it: string) => el.querySelector(it)!.getBoundingClientRect();
            const [card, square] = [el.getBoundingClientRect(), box("span")];
            const [icon, title, words] = [box("img"), box("h3"), box("p")];
            return {
              drawn: {
                square: [square.width, square.height].map(Math.round),
                icon: [icon.width, icon.height].map(Math.round),
                centred: [icon.left - square.left, icon.top - square.top].map(Math.round),
                // 16px of padding inside the card's 1px line, on every side.
                start: Math.round(rtl ? card.right - square.right : square.left - card.left),
                head: Math.round(square.top - card.top),
                foot: Math.round(card.bottom - words.bottom),
                under: Math.round(words.top - title.bottom),
              },
              clear: Math.round(title.top - square.bottom),
              row: Math.round(card.top),
              height: card.height,
              cut: el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth,
            };
          });
        });
        expect(all).toHaveLength(6);
        for (const { drawn, clear, row, height, cut } of all) {
          expect(drawn, `at ${at ?? "the phone's width"}`).toEqual({
            square: [40, 40],
            icon: [20, 20],
            centred: [10, 10],
            start: 17,
            head: 17,
            foot: 17,
            under: 8,
          });
          expect(clear).toBeGreaterThanOrEqual(32);
          expect(cut).toBe(false);
          // From lg none is under the feature cards' 260px.
          if (at && at >= 1024) expect(height).toBeGreaterThanOrEqual(260);
          for (const other of all)
            if (other.row === row) expect(other.height).toBeCloseTo(height, 1);
        }
      }
    });
  }

  test("draws the square with a line alone, a fifth of the ink", async ({ page }) => {
    const square = cards(page).first().locator("span");
    await expect(square).toHaveCSS("border-top-width", "1px");
    await expect(square).toHaveCSS("border-top-left-radius", "0px");
    await expect(square).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(square).toHaveCSS("border-top-color", /[ /]0\.2\)$/);
  });
});

test("puts each title on the left half and its content on the right, from lg", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The title stacks above the content on a phone.");
  for (const name of ["Mission", "Vision", "Values"]) {
    const section = region(page, name);
    const heading = (await section.getByRole("heading", { level: 2 }).boundingBox())!;
    const content = (await section.locator("h2 + div").boundingBox())!;
    const middle = heading.x + (content.x + content.width - heading.x) / 2;
    expect(heading.x + heading.width, name).toBeLessThanOrEqual(middle);
    expect(content.x, name).toBeGreaterThanOrEqual(middle - 1);
  }
});

test.describe("values", () => {
  test("opens one row on click and closes the last", async ({ page }) => {
    await rows(page).nth(0).locator("summary").click();
    await expect(rows(page).nth(0)).toHaveAttribute("open", "");
    await rows(page).nth(2).locator("summary").click();
    await expect(rows(page).nth(2)).toHaveAttribute("open", "");
    await expect(rows(page).nth(0)).not.toHaveAttribute("open");
    expect(await openCount(page)).toBe(1);
  });

  test("opens from the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "WebKit on iPhone skips summaries on Tab; the click test covers touch.");
    await rows(page).nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(rows(page).nth(1)).toHaveAttribute("open", "");
  });

  test("keeps a row the mouse opened open when it is then clicked", async ({ page, isMobile }) => {
    // The pointer reaches the row, and opens it, before the click lands; the
    // click must not undo that. A second click closes it as usual.
    test.skip(isMobile, "Hover is for a mouse.");
    const summary = rows(page).nth(2).locator("summary");
    await summary.click();
    await expect(rows(page).nth(2)).toHaveAttribute("open", "");
    await summary.click();
    await expect(rows(page).nth(2)).not.toHaveAttribute("open");
  });

  test("opens under a resting mouse, one at a time, and closes when it leaves", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Hover is for a mouse; a phone opens rows by tapping.");
    await rows(page).nth(1).locator("summary").hover();
    await expect(rows(page).nth(1)).toHaveAttribute("open", "");
    await rows(page).nth(3).locator("summary").hover();
    await expect(rows(page).nth(3)).toHaveAttribute("open", "");
    await expect(rows(page).nth(1)).not.toHaveAttribute("open");
    expect(await openCount(page)).toBe(1);
    await page.mouse.move(0, 0);
    await expect(rows(page).nth(3)).not.toHaveAttribute("open");
    expect(await openCount(page)).toBe(0);
  });

  test("keeps a row the visitor clicked open after the mouse leaves", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Hover is for a mouse.");
    await rows(page).nth(2).locator("summary").click();
    await page.mouse.move(0, 0);
    await expect(rows(page).nth(2)).toHaveAttribute("open", "");
  });

  test("numbers the rows 01 to 05", async ({ page }) => {
    const numbers = await rows(page).evaluateAll((all) =>
      all.map((el) => el.querySelector('summary [aria-hidden="true"]')?.textContent),
    );
    expect(numbers).toEqual(["01", "02", "03", "04", "05"]);
  });
});

test("is accessible, and fits the screen", async ({ page }) => {
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
  await expectNoEmDash(page.locator("main"));
});

test("is accessible with a value open", async ({ page }) => {
  await rows(page).nth(0).locator("summary").click();
  await expectAccessible(page, { include: "[data-about-values]" });
});

test.describe("without JavaScript", () => {
  // The rows are native <details>, so the page owes nothing to the hover
  // island: tapping, one-at-a-time and every answer work from the HTML alone.
  test.use({ javaScriptEnabled: false });

  test("still opens values on click, one at a time", async ({ page }) => {
    // The click is dispatched to the summary rather than driven through the
    // mouse. What is under test is the browser's own toggle and the `name`
    // group, which a dispatched click runs exactly as a real one; hit-testing
    // is the JavaScript-on click test's job. With JavaScript off an idle page
    // paints no frames, and Playwright's mouse click, which waits on frames to
    // judge the row still, hung under parallel load (Galaxy S24, 2026-10-07).
    const summary = (index: number) => rows(page).nth(index).locator("summary");
    await summary(0).dispatchEvent("click");
    await expect(rows(page).nth(0)).toHaveAttribute("open", "");
    await summary(4).dispatchEvent("click");
    await expect(rows(page).nth(4)).toHaveAttribute("open", "");
    await expect(rows(page).nth(0)).not.toHaveAttribute("open");
  });

  test("serves every value's answer in the HTML", async ({ page }) => {
    const answers = await rows(page).evaluateAll((all) =>
      all.map((el) => el.querySelector("p")?.textContent?.length ?? 0),
    );
    expect(answers).toHaveLength(5);
    answers.forEach((length) => expect(length).toBeGreaterThan(20));
  });
});

test("waits to load the photograph, below the fold, then loads it", async ({ page }) => {
  const img = page.locator("[data-about-mission-media] img");
  await expect(img).toHaveAttribute("loading", "lazy");
  await expect(page.locator("[data-about-hero] img")).toHaveAttribute("loading", "eager");
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
});

// Shivanshu's picture, 2026-12-21: the people and the tower stand at its right,
// from 58% to 87% of its width, and the crop keeps them in both languages.
for (const path of ["/about", "/ar/about"]) {
  test(`stands the opening's picture across the column, its people and its tower in: ${path}`, async ({
    page,
    isMobile,
  }) => {
    for (const width of isMobile ? [320, page.viewportSize()!.width] : [768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const img = page.locator("[data-about-hero] img");
      const { box, cards, title, shown } = await img.evaluate((el) => {
        const box = el.parentElement!.getBoundingClientRect();
        const drawn = el.getBoundingClientRect();
        const [x, y] = getComputedStyle(el).objectPosition.split(" ").map(parseFloat);
        // Covering its own box, which is taller than its frame and slides in it:
        // the part of the picture on show, as shares of it.
        const { naturalWidth, naturalHeight } = el as HTMLImageElement;
        const scale = Math.max(drawn.width / naturalWidth, drawn.height / naturalHeight);
        const part = (size: number, whole: number, at: number, slid: number, frame: number) => {
          const from = (1 - size / (whole * scale)) * (at / 100) + slid / (whole * scale);
          return [from, from + frame / (whole * scale)];
        };
        return {
          box: box.toJSON() as DOMRect,
          cards: document
            .querySelector("[data-about-approach] ul")!
            .getBoundingClientRect()
            .toJSON(),
          title: document.querySelector("#approach")!.getBoundingClientRect().top,
          shown: {
            x: part(drawn.width, naturalWidth, x!, box.left - drawn.left, box.width),
            y: part(drawn.height, naturalHeight, y!, box.top - drawn.top, box.height),
          },
        };
      });
      expect([box.left, box.right], `the cards' edges at ${width}`).toEqual([
        cards.left,
        cards.right,
      ]);
      expect(box.height).toBeLessThanOrEqual(630.5);
      expect(box.width / box.height).toBeCloseTo(
        width < 768 ? 4 / 5 : Math.max(16 / 7, box.width / 630),
        1,
      );
      expect(title - box.bottom, "the section's room").toBeCloseTo(96, 0);
      expect(shown.x[0]!, `the first of the people at ${width}`).toBeLessThan(0.575);
      expect(shown.x[1]!, `the tower at ${width}`).toBeGreaterThan(0.87);
      // Before a scroll, the tower but for its spire. The rest slides in.
      expect(shown.y[0]!, `the tower at ${width}`).toBeLessThan(0.18);
      expect(shown.y[1]!, `the people to the knee at ${width}`).toBeGreaterThan(0.7);
      await expectNoHorizontalOverflow(page);
    }
  });
}

// Its height is its box's, never the file's: held back, nothing under it moves
// as it lands.
test("holds the picture's place before it comes, and moves nothing as it does", async ({
  page,
}) => {
  let land = () => {};
  const held = new Promise<void>((done) => (land = done));
  await page.route(/_next\/image/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/about", { waitUntil: "commit" });
  const img = page.locator("[data-about-hero] img");
  await expect(page.locator("#approach")).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  const places = () =>
    page.evaluate(() =>
      ["[data-about-hero] img", "#approach"].map((at) => {
        const { top, height } = document.querySelector(at)!.getBoundingClientRect();
        return [top + scrollY, height];
      }),
    );
  const before = await places();
  expect(before[0]![1]).toBeGreaterThan(200);
  land();
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  expect(await places()).toEqual(before);
});

// The nav and the footer link About on every page, and Next fetches it ahead
// from each: its picture must not come too.
test("is not sent for by the pages that link to this one", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(decodeURIComponent(request.url())));
  await page.goto("/contact");
  await expectHydrated(page);
  await page.waitForLoadState("networkidle");
  // Read outside the page: a page that parses HTML itself is reported by our
  // own Trusted Types header.
  const html = await (await page.request.get("/about")).text();
  const src = html.match(/data-about-hero[^]*?<img[^>]* src="([^"]+)"/)![1]!;
  const file = new URL(src.replaceAll("&amp;", "&"), "http://x").searchParams.get("url")!;
  expect(file).toMatch(/^(\/|https:)/);
  expect(asked.filter((url) => url.includes(file))).toEqual([]);
});

test("opens on its words at the start, with no photograph above them", async ({ page }) => {
  // 2026-12-12: "About Us" over office towers gave way to words, the vision's
  // until 2026-12-19 and the page's own since, over their picture (2026-12-21).
  const opening = page.locator("[data-about-hero]");
  const box = async (el: ReturnType<Page["locator"]>) => (await el.boundingBox())!;
  const title = await box(opening.locator("h1"));
  const lead = await box(opening.locator("p"));
  const approach = await box(region(page, "How we work").locator("h2"));
  expect(Math.abs(title.x - approach.x)).toBeLessThan(1);
  expect(Math.abs(lead.x - title.x)).toBeLessThan(1);
  expect(lead.y).toBeGreaterThan(title.y + title.height);
  const frame = await box(opening.locator("img").locator(".."));
  expect(frame.y).toBeGreaterThan(lead.y + lead.height);
});

test.describe("approach on a tablet", () => {
  test.use({ viewport: { width: 900, height: 1100 } });

  test("sets the cards two across, three rows deep", async ({ page, isMobile }) => {
    test.skip(isMobile, "A viewport override on a phone project is not a tablet.");
    const lefts = await region(page, "How we work")
      .getByRole("listitem")
      .evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(2);
    expect(lefts.filter((left) => left === lefts[0])).toHaveLength(3);
  });
});

test("never has two values open as a mouse sweeps down the list", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hover is for a mouse.");
  for (let index = 0; index < 5; index += 1) {
    await rows(page).nth(index).locator("summary").hover();
    await expect(rows(page).nth(index)).toHaveAttribute("open", "");
    expect(await openCount(page), `after row ${index + 1}`).toBe(1);
  }
});

test("leaves a value opened from the keyboard open when a mouse crosses it", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Hover is for a mouse.");
  const summary = rows(page).nth(1).locator("summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(rows(page).nth(1)).toHaveAttribute("open", "");
  await summary.hover();
  await page.mouse.move(0, 0);
  await expect(rows(page).nth(1)).toHaveAttribute("open", "");
});

test("describes each approach icon beside its card's title", async ({ page }) => {
  // No picture on the site is decoration (Shivanshu, 2026-12-03): each icon
  // says what it depicts, and its card's title still follows it.
  const icons = region(page, "How we work").getByRole("img");
  await expect(icons).toHaveCount(6);
  for (const alt of await icons.evaluateAll((all) => all.map((img) => img.getAttribute("alt"))))
    expect(alt!.split(" ").length).toBeGreaterThanOrEqual(3);
  await expect(region(page, "How we work").getByRole("heading", { level: 3 })).toHaveCount(6);
});

test("lines the approach title up with the section titles below it", async ({ page }) => {
  const lefts = await page
    // The contact card's is inside its frame.
    .locator("main h2:not(#contact-card)")
    .evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(lefts).size, lefts.join(", ")).toBe(1);
});

test.describe("200% zoom @zoom", () => {
  test("keeps every approach card's words inside it, and the page within the screen", async ({
    page,
  }) => {
    await page.goto("/about");
    const overflowing = await region(page, "How we work")
      .getByRole("listitem")
      .evaluateAll((all) =>
        all.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent),
      );
    expect(overflowing).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  test("keeps the values usable", async ({ page }) => {
    await page.goto("/about");
    await rows(page).nth(0).locator("summary").click();
    await expect(rows(page).nth(0)).toHaveAttribute("open", "");
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("faq", () => {
  const faqRows = (page: Page) => region(page, "Frequently asked questions").locator("details");

  test("opens one question at a time, without touching the values", async ({ page }) => {
    await rows(page).nth(0).locator("summary").click();
    await faqRows(page).nth(0).locator("summary").click();
    await expect(faqRows(page).nth(0)).toHaveAttribute("open", "");
    await faqRows(page).nth(3).locator("summary").click();
    await expect(faqRows(page).nth(3)).toHaveAttribute("open", "");
    await expect(faqRows(page).nth(0)).not.toHaveAttribute("open");
    // A separate group: opening a question leaves the value open.
    await expect(rows(page).nth(0)).toHaveAttribute("open", "");
  });

  // 2026-12-12: one size for every section title, the contact card's too.
  test("sets its title as every section's, Values and the contact card too", async ({ page }) => {
    const size = (name: string) =>
      region(page, name)
        .getByRole("heading", { level: 2 })
        .evaluate((el) => getComputedStyle(el).fontSize);
    const card = await page
      .locator("#contact-card")
      .evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size("Frequently asked questions")).toBe(card);
    expect(await size("Values")).toBe(card);
  });

  test("does not open on hover; the questions are click-only, as on /contact", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Hover is for a mouse.");
    await faqRows(page).nth(1).locator("summary").hover();
    await expect(faqRows(page).nth(1)).not.toHaveAttribute("open");
  });

  test("opens from the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "WebKit on iPhone skips summaries on Tab; the click test covers touch.");
    await faqRows(page).nth(2).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(faqRows(page).nth(2)).toHaveAttribute("open", "");
  });

  test("is accessible with a question open", async ({ page }) => {
    await faqRows(page).nth(4).locator("summary").click();
    await expect(faqRows(page).nth(4)).toHaveAttribute("open", "");
    await expectAccessible(page, { include: "[data-about-faqs]" });
    await expectNoEmDash(region(page, "Frequently asked questions"));
  });

  test("sets the title on the left half and the questions on the right, from lg", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Stacked on a phone.");
    const section = region(page, "Frequently asked questions");
    const heading = (await section.getByRole("heading", { level: 2 }).boundingBox())!;
    const first = (await faqRows(page).first().boundingBox())!;
    expect(first.x).toBeGreaterThan(heading.x + heading.width);
  });

  // The title stood alone in its column until 2026-12-12, then had a line of
  // underlined text under it until 2026-12-19 (Shivanshu: the site's button).
  test("ends the questions on a button to every question", async ({ page }) => {
    const button = region(page, "Frequently asked questions").getByRole("link", {
      name: "All questions",
    });
    await expectFaqButton(button, page);
    await button.click();
    await expect(page).toHaveURL(/\/faq$/);
  });
});

// Shivanshu, 2026-12-21: a card in place of the homepage's short form.
test("puts the contact card above the questions, and no form on the page", async ({ page }) => {
  const card = (await page.locator('section[aria-labelledby="contact-card"]').boundingBox())!;
  const faq = (await region(page, "Frequently asked questions").boundingBox())!;
  expect(faq.y - (card.y + card.height)).toBeCloseTo(96, 0);
  await expect(page.locator("main form")).toHaveCount(0);
});

test("rules the values and questions without a double line at the top", async ({ page }) => {
  // The section's rule sits just above the first row, so the first row draws
  // none of its own (2026-10-07); every other row keeps its divider.
  for (const name of ["Values", "Frequently asked questions"]) {
    const tops = await region(page, name)
      .locator("details")
      .evaluateAll((all) => all.map((el) => getComputedStyle(el).borderTopWidth));
    expect(tops[0], name).toBe("0px");
    for (const top of tops.slice(1)) expect(top, name).toBe("1px");
  }
});
