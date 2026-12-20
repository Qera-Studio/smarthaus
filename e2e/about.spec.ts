import type { Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectFaqButton,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";
import { line, sentMail, uniqueName } from "./mail";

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
    "home-enquiry",
    "about-faqs",
  ]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "One team for everything that runs your home",
  );
});

// The layer's vertical offset inside its frame, in px, read two frames after
// any scroll so the scroll-driven style has caught up: read straight after a
// jump it was sometimes the old position (iPhone 17 on CI, 2026-10-07).
const shift = async (page: Page, which: "mission") => {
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

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("keeps the photograph still", async ({ page }) => {
    const names = () =>
      page
        .locator("[data-parallax]")
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).animationName));
    expect(await names()).toEqual(["none"]);
    await page.locator("[data-about-mission-media]").scrollIntoViewIfNeeded();
    const before = await shift(page, "mission");
    await page.evaluate(() => window.scrollBy(0, 300));
    expect(await shift(page, "mission")).toBe(before);
  });
});

test("keeps the photograph's edge out of sight while it travels", async ({ page }) => {
  // Each layer overhangs its frame above and below at every scroll position.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const y of [0, 150, 300, 600, height * 0.25, height * 0.35, height * 0.45]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const overhangs = await page.locator("[data-parallax]").evaluateAll((all) =>
      all.map((el) => {
        const frame = el.parentElement!.getBoundingClientRect();
        const layer = el.getBoundingClientRect();
        return layer.top <= frame.top + 0.5 && layer.bottom >= frame.bottom - 0.5;
      }),
    );
    expect(overhangs, `at scrollY ${y}`).toEqual([true]);
  }
});

test.describe("mission and vision", () => {
  const dark = (page: Page) => page.locator("[data-about-dark]");

  test("runs from edge to edge", async ({ page }) => {
    const { box, vw } = await dark(page).evaluate((el) => ({
      box: el.getBoundingClientRect().toJSON() as DOMRect,
      vw: document.documentElement.clientWidth,
    }));
    expect(box.left).toBeLessThanOrEqual(0.5);
    expect(box.right).toBeGreaterThanOrEqual(vw - 0.5);
  });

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

  test("sets each card's text at body size in the softer ink", async ({ page }) => {
    // 2026-12-12: it was 12px at 70%, small grey on beige. The titles still
    // lead, a card heading in the full ink; brown-700 is 7.74:1 on the tint.
    const bodies = await region(page, "How we work")
      .locator("li p")
      .evaluateAll((all) =>
        all.map((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).color]),
      );
    expect(bodies).toHaveLength(6);
    for (const body of bodies) expect(body).toEqual(["16px", "rgb(82, 60, 42)"]);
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

  // The design review (2026-12-12): icon at the head and words at the foot
  // left every card an empty middle. Now they read down from the top together.
  test("keeps the icon, the title and the words together, with no empty middle", async ({
    page,
  }) => {
    const gaps = await cards(page).evaluateAll((all) =>
      all.map((el) => {
        const icon = el.querySelector("img")!.getBoundingClientRect();
        const title = el.querySelector("h3")!.getBoundingClientRect();
        return title.top - icon.bottom;
      }),
    );
    for (const gap of gaps) expect(gap).toBeLessThanOrEqual(24);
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
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
});

test("opens on its words at the start, with no photograph above them", async ({ page }) => {
  // 2026-12-12: "About Us" over office towers gave way to words, the vision's
  // until 2026-12-19 and the page's own since.
  const opening = page.locator("[data-about-hero]");
  await expect(opening.locator("img")).toHaveCount(0);
  const box = async (el: ReturnType<Page["locator"]>) => (await el.boundingBox())!;
  const title = await box(opening.locator("h1"));
  const lead = await box(opening.locator("p"));
  const approach = await box(region(page, "How we work").locator("h2"));
  expect(Math.abs(title.x - approach.x)).toBeLessThan(1);
  expect(Math.abs(lead.x - title.x)).toBeLessThan(1);
  expect(lead.y).toBeGreaterThan(title.y + title.height);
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
    .locator("main h2")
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

  // 2026-12-12: one size for every section title; it was the enquiry's, a
  // step under the rest.
  test("sets its title as every section's, Values and the enquiry too", async ({ page }) => {
    const size = (name: string) =>
      region(page, name)
        .getByRole("heading", { level: 2 })
        .evaluate((el) => getComputedStyle(el).fontSize);
    const enquiry = await page
      .locator('section[aria-labelledby="home-enquiry"] h2')
      .evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size("Frequently asked questions")).toBe(enquiry);
    expect(await size("Values")).toBe(enquiry);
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

test.describe("enquiry", () => {
  const enquiry = (page: Page) => page.locator('section[aria-labelledby="home-enquiry"]');

  test("shows the homepage's short form, above the FAQ", async ({ page }) => {
    const section = enquiry(page);
    await expect(section.getByRole("heading", { level: 2 })).toHaveText("Book a site visit");
    for (const label of ["Name", "Email", "Phone", "Message"]) {
      await expect(section.getByLabel(label)).toBeVisible();
    }
    const sectionBox = (await section.boundingBox())!;
    const faqBox = (await region(page, "Frequently asked questions").boundingBox())!;
    expect(faqBox.y).toBeGreaterThanOrEqual(sectionBox.y + sectionBox.height - 1);
  });

  test("sends a lead from /about, as from the homepage, and thanks them", async ({ page }) => {
    // The form is the homepage's own, so this checks the wiring on this page:
    // one email reaches the inbox, addressed with the lead's name.
    const name = uniqueName("Emma");
    const section = enquiry(page);
    await section.getByLabel("Name").fill(name);
    await section.getByLabel("Phone").fill("0543755150");
    await section.getByLabel("Email").fill("emma@example.com");
    await section.getByRole("button", { name: "Book a site visit" }).click();
    await expect(page.getByRole("status")).toContainText(name);
    const mail = await sentMail(name);
    expect(line(mail, "Name")).toBe(name);
    expect(line(mail, "Phone")).toBe("+971543755150");
  });

  test("still names the field when the number is wrong", async ({ page }) => {
    const section = enquiry(page);
    await section.getByLabel("Name").fill("Emma");
    await section.getByLabel("Phone").fill("12345");
    await section.getByRole("button", { name: "Book a site visit" }).click();
    await expect(section.getByRole("alert")).toContainText(
      "Please enter a valid UAE mobile number",
    );
  });

  test("names one form on the page, so its ids cannot clash", async ({ page }) => {
    await expect(page.locator("main form")).toHaveCount(1);
  });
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
