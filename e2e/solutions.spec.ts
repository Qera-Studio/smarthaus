import {
  expectAccessible,
  expectFaqButton,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";
import { altFor } from "../src/lib/picture-alt";
import DRAWINGS from "../src/components/Solution/drawings.json";
import { SITE_SETTINGS } from "../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../sanity/seed/solutions";

/**
 * A solution's page (Figma 4903:4464, 2026-11-15), and the opening that
 * takes a visitor there from the nav's Solutions menu: the menu's picture
 * grows into the page's, half the screen, in one view transition. Read from
 * the ci dataset, which holds the seed's cameras page.
 */

const PAGE = "/solutions/cameras";
const TITLE = "Cameras & CCTV";
// The features grid, by its heading: since 2026-11-16 the "Works with"
// section sits between it and the hero, with h3s and Lucide arrows of its own.
const FEATURES = 'section[aria-labelledby="solution-features"]';
// The process under the features (Shivanshu, 2026-11-16): visit, install, maintain.
const PROCESS = 'section[aria-labelledby="solution-process"]';

const header = (page: Page) => page.locator("header");
// The box that asks for a visit, by its button: on the black since 2026-12-19
// it needs no data-ground of its own.
const slabOf = (page: Page) =>
  page.locator(FEATURES).getByRole("link", { name: "Book a site visit" }).locator("..");
const zone = (page: Page) => header(page).locator("[data-menu-zone]");
const trigger = (page: Page) => zone(page).locator("> button");
const panel = (page: Page) => zone(page).locator("[data-menu-panel]");

/**
 * Records every view transition the page starts, and how it ends, from before
 * the page's own scripts run. A transition that fails to start rejects ready.
 */
async function watchTransitions(page: Page) {
  await page.addInitScript(() => {
    const start = document.startViewTransition?.bind(document);
    const log: { ready?: boolean; error?: string; finished?: boolean }[] = [];
    (window as unknown as { __transitions: typeof log }).__transitions = log;
    if (!start) return;
    document.startViewTransition = ((arg: Parameters<typeof start>[0]) => {
      const entry: (typeof log)[number] = {};
      log.push(entry);
      const transition = start(arg);
      transition.ready.then(
        () => {
          entry.ready = true;
          // The layers as they start: the bar's name, and what animates each.
          const bar = document.querySelector("[data-site-nav]");
          (window as unknown as { __layers: object }).__layers = {
            bar: bar ? getComputedStyle(bar).viewTransitionName : "",
            animations: document
              .getAnimations()
              .filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement)
              .map(
                (a) =>
                  `${(a.effect as KeyframeEffect).pseudoElement} ${(a as CSSAnimation).animationName}`,
              ),
          };
        },
        (error: unknown) => (entry.error = String(error)),
      );
      transition.finished.then(() => (entry.finished = true));
      return transition;
    }) as typeof document.startViewTransition;
  });
}

const transitions = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __transitions: { ready?: boolean; error?: string; finished?: boolean }[];
        }
      ).__transitions,
  );

/** What the opening must leave behind: no names, no attribute. */
async function expectSettled(page: Page) {
  await expect(page.locator("html")).not.toHaveAttribute("data-solution-opening", "");
  await expect(page.locator("html")).not.toHaveAttribute("data-solution-leaving", "");
  await expect(page.locator("[data-site-nav]")).toHaveCSS("view-transition-name", "none");
  const named = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>("*")].filter((el) => el.style.viewTransitionName)
        .length,
  );
  expect(named).toBe(0);
}

/**
 * Every solution's page (Shivanshu, 2026-11-15: all eight), each read from
 * its own document. Cameras has its own describe below; these hold what every
 * page must do.
 */
for (const [slug, solution] of Object.entries(SOLUTION_PAGES)) {
  const path = `/solutions/${slug}`;

  test.describe(`every solution page: ${path}`, () => {
    test("responds 200 with one h1, its title, and passes axe", async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveText(solution.title);
      await expectAccessible(page);
    });

    test("fits the screen, with no em dash anywhere", async ({ page }) => {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
      await expectNoEmDash(page.locator("main"));
    });

    test("shows its nine features, its picture, and its dark box to the contact page", async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator(`${FEATURES} h3`).filter({ hasNot: page.locator("a") })).toHaveText(
        solution.features.items.map((item) => item.title),
      );
      await expect(page.locator(`${FEATURES} svg.lucide`)).toHaveCount(9);
      // Lazy, and WebKit loads it only near the screen: go to it, then wait.
      const picture = page.locator(FEATURES).locator("img").first();
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toBeVisible();
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBeGreaterThan(0);
      await expect(
        page.locator(FEATURES).getByRole("link", { name: "Book a site visit" }),
      ).toHaveAttribute("href", "/contact");
    });

    test("shows its process: three steps, each under its own drawing, drawn in the page", async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator(`${PROCESS} h2`)).toHaveText(solution.process.heading);
      await expect(page.locator(`${PROCESS} li h3`)).toHaveText(
        solution.process.steps.map((step) => step.title),
      );
      // Inline since 2026-12-19, so their parts can move: nothing to fetch.
      const drawings = page.locator(`${PROCESS} li [role=img]`);
      await expect(drawings).toHaveCount(3);
      await expect(page.locator(`${PROCESS} img`)).toHaveCount(0);
      for (const drawing of await drawings.all()) {
        await drawing.scrollIntoViewIfNeeded();
        await expect(drawing.locator("svg")).toBeVisible();
        expect((await drawing.locator("svg").boundingBox())!.height).toBeGreaterThan(100);
      }
    });

    test("is in search, reviewed and approved", async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /^index, follow/,
      );
    });
  });
}

test.describe(PAGE, () => {
  test("responds 200 with exactly one h1, the solution's name", async ({ page }) => {
    const response = await page.goto(PAGE);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(TITLE);
  });

  test("passes axe accessibility checks", async ({ page }) => {
    await page.goto(PAGE);
    await expectAccessible(page);
  });

  test("fits the screen without scrolling sideways", async ({ page }) => {
    await page.goto(PAGE);
    await expectNoHorizontalOverflow(page);
  });

  test("uses no em dash, in the answers either", async ({ page }) => {
    await page.goto(PAGE);
    await expectNoEmDash(page.locator("main"));
  });

  // Works with went under the hero on 2026-11-16 (Shivanshu).
  test("reads hero, works with, features, process, questions, enquiry, articles, in that order", async ({
    page,
  }) => {
    await page.goto(PAGE);
    await expect(page.locator("main h2")).toHaveText([
      "Cameras that do more than watch",
      "How the cameras work",
      "One team, start to finish",
      "Questions about cameras",
      "Plan your cameras with us",
      "Related articles",
    ]);
  });

  test("shows nine features, each with its icon", async ({ page }) => {
    await page.goto(PAGE);
    const features = page.locator(`${FEATURES} h3`).filter({ hasNot: page.locator("a") });
    await expect(features).toHaveCount(9);
    await expect(page.locator(`${FEATURES} svg.lucide`)).toHaveCount(9);
    const icon = await page.locator(`${FEATURES} svg.lucide`).first().boundingBox();
    expect(icon).toMatchObject({ width: 28, height: 28 });
  });

  test("sends the dark box's button to the contact page", async ({ page }) => {
    await page.goto(PAGE);
    const button = page
      .locator("[data-ground=dark]")
      .getByRole("link", { name: "Book a site visit" });
    await expect(button).toHaveAttribute("href", "/contact");
    await expect(button).toBeVisible();
  });

  test("opens one question at a time", async ({ page }) => {
    await page.goto(PAGE);
    await expectHydrated(page);
    const questions = page.locator("details[name=solution-faq]");
    await expect(questions).toHaveCount(10);
    await questions.nth(0).locator("summary").click();
    await expect(questions.nth(0)).toHaveAttribute("open", "");
    await questions.nth(1).locator("summary").click();
    await expect(questions.nth(1)).toHaveAttribute("open", "");
    await expect(questions.nth(0)).not.toHaveAttribute("open", "");
  });

  test("offers the short enquiry form", async ({ page }) => {
    await page.goto(PAGE);
    const form = page.locator("section", {
      has: page.getByRole("heading", { name: "Plan your cameras with us" }),
    });
    await expect(form.getByLabel("Name")).toBeVisible();
    await expect(form.getByRole("button", { name: "Book a site visit" })).toBeVisible();
  });

  test("ends on three articles, the newest security one first", async ({ page }) => {
    await page.goto(PAGE);
    const related = page.locator("section", {
      has: page.getByRole("heading", { name: "Related articles" }),
    });
    const links = related.locator("h3 a");
    await expect(links).toHaveCount(3);
    await expect(links.first()).toHaveAttribute("href", "/blog/garage-doors-and-gates");
  });

  test("is in search, and describes itself as a page of the site", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index, follow/);
    // Parsed, not matched by text: Playwright's text matching skips what is
    // inside a <script>, so a hasText filter on one never finds anything.
    const types = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.flatMap(
          (el) => (JSON.parse(el.textContent ?? "{}")["@graph"] ?? []) as { "@type": string }[],
        ),
      );
    expect(types.map((n) => n["@type"])).toEqual(
      expect.arrayContaining(["WebPage", "BreadcrumbList"]),
    );
  });

  // Every solution in the menu has a page since 2026-11-15, Lighting's too:
  // an address that is no solution's is the 404 now.
  test("answers an address that is no solution's with a 404", async ({ page }) => {
    const response = await page.goto("/solutions/sauna");
    expect(response?.status()).toBe(404);
  });
});

test.describe("its layout, from lg", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the desktop's grid");
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto(PAGE);
  });

  test("puts the picture on the screen's left half, from under the nav to the foot", async ({
    page,
  }) => {
    const picture = (await page.locator("[data-solution-picture]").boundingBox())!;
    const bar = (await page.locator("header").boundingBox())!;
    expect(picture.x).toBe(0);
    expect(picture.width).toBe(720);
    expect(picture.y).toBeLessThanOrEqual(bar.y);
    expect(Math.round(picture.y + picture.height)).toBe(900);
  });

  test("centres the title and its line beside it, 64px off, left aligned", async ({ page }) => {
    const title = (await page.locator("h1").boundingBox())!;
    const lede = (await page.locator("[data-solution-copy] p").boundingBox())!;
    expect(title.x).toBe(784);
    expect(lede.x).toBe(784);
    // Centred on the screen under the contact bar, within a line.
    const middle = (title.y + lede.y + lede.height) / 2;
    const bar = (await page.locator("header").boundingBox())!.y;
    expect(Math.abs(middle - (bar + 900) / 2)).toBeLessThan(40);
  });

  /**
   * Every box in the grid, against the grid's own corner, and the pitch of a
   * column and a row: a box and the 1px line after it. The columns are a
   * fifth of a width that is not a whole number of pixels, so positions are
   * compared to within a pixel and a half.
   */
  async function grid(page: Page) {
    return page.evaluate(() => {
      const grid = document.querySelector('section[aria-labelledby="solution-features"] h3')!
        .parentElement!.parentElement!.parentElement!;
      const g = grid.getBoundingClientRect();
      const boxes = [...grid.children].map((kid) => {
        const r = kid.getBoundingClientRect();
        return { x: r.x - g.x, y: r.y - g.y, w: r.width, h: r.height };
      });
      // 1px frame each side, 1px between: five columns and four lines.
      const column = (g.width - 2 + 1) / 5;
      const row = boxes[0]!.h + 1;
      return { boxes, column, row };
    });
  }

  const near = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1.5);

  test("lays the nine features round the picture, five by three", async ({ page }) => {
    const { boxes, column, row } = await grid(page);
    expect(boxes).toHaveLength(11);
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [2, 1],
      [3, 1],
      [4, 1],
      [2, 2],
    ];
    cells.forEach(([col, line], index) => {
      near(boxes[index]!.x, 1 + col! * column);
      near(boxes[index]!.y, 1 + line! * row);
      near(boxes[index]!.w, column - 1);
    });
  });

  test("puts the picture at the bottom left, two by two", async ({ page }) => {
    const { boxes, column, row } = await grid(page);
    const picture = boxes[9]!;
    near(picture.x, 1);
    near(picture.y, 1 + row);
    near(picture.w, 2 * column - 1);
    near(picture.h, 2 * row - 1);
  });

  test("puts the dark box across the bottom row's last two", async ({ page }) => {
    const { boxes, column, row } = await grid(page);
    const slab = boxes[10]!;
    near(slab.x, 1 + 3 * column);
    near(slab.y, 1 + 2 * row);
    near(slab.w, 2 * column - 1);
    near(slab.h, row - 1);
    // Brown-800, apart from the features' black since 2026-12-19.
    await expect(slabOf(page)).toHaveCSS("background-color", "rgb(43, 36, 29)");
  });

  test("keeps each box about as tall as it is wide, as the design's are", async ({ page }) => {
    const box = (await page.locator(`${FEATURES} h3`).first().locator("../..").boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(260);
    expect(box.height / box.width).toBeLessThan(1.2);
  });

  test("pins each feature's words to its foot", async ({ page }) => {
    const box = (await page.locator(`${FEATURES} h3`).first().locator("../..").boundingBox())!;
    const words = (await page.locator(`${FEATURES} h3`).first().locator("..").boundingBox())!;
    expect(Math.round(words.y + words.height)).toBe(Math.round(box.y + box.height - 16));
  });

  // Shivanshu, 2026-11-15: 4px under the design's 24 over 20. The h2 is a
  // section title like any other since 2026-12-12; it was 4px under them.
  test("sets a feature 20px over 16px, the dark box's line 20px", async ({ page }) => {
    await expect(page.locator(`${FEATURES} h3`).first()).toHaveCSS("font-size", "20px");
    await expect(page.locator(`${FEATURES} h3 + p`).first()).toHaveCSS("font-size", "16px");
    await expect(slabOf(page).locator("p")).toHaveCSS("font-size", "20px");
    await expect(page.locator(`${FEATURES} h2`)).toHaveCSS("font-size", "40px");
  });

  // Shivanshu, 2026-11-15: the line top left, left aligned; the button bottom right.
  test("puts the dark box's line at its top left and the button at its bottom right", async ({
    page,
  }) => {
    const slab = slabOf(page);
    const box = (await slab.boundingBox())!;
    const line = (await slab.locator("p").boundingBox())!;
    const button = (await slab.getByRole("link", { name: "Book a site visit" }).boundingBox())!;
    near(line.x, box.x + 24);
    near(line.y, box.y + 24);
    near(button.x + button.width, box.x + box.width - 24);
    near(button.y + button.height, box.y + box.height - 24);
    await expect(slab.locator("p")).toHaveCSS("text-align", "start");
  });

  // 2026-12-12: at the start, like every section title but the closing bands;
  // centred from 2026-11-16.
  test("sets the process's heading and its line at the start, over the first card", async ({
    page,
  }) => {
    const card = (await page.locator(`${PROCESS} li`).first().boundingBox())!;
    for (const part of ["h2", "h2 + p"]) {
      const box = (await page.locator(`${PROCESS} ${part}`).boundingBox())!;
      near(box.x, card.x);
      await expect(page.locator(`${PROCESS} ${part}`)).toHaveCSS("text-align", "start");
    }
  });

  test("sets the three cards in one row, one height, every title level", async ({ page }) => {
    const cards = await page.locator(`${PROCESS} li`).evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        const title = item.querySelector("h3")!.getBoundingClientRect();
        return { y: box.y, height: box.height, title: title.top };
      }),
    );
    expect(cards).toHaveLength(3);
    expect(new Set(cards.map((card) => Math.round(card.y))).size).toBe(1);
    expect(new Set(cards.map((card) => Math.round(card.height))).size).toBe(1);
    expect(new Set(cards.map((card) => Math.round(card.title))).size).toBe(1);
  });

  // The words' row is as tall as the longest; that one reaches the foot.
  test("sets the words in the card's lower part, the longest 16px off its foot", async ({
    page,
  }) => {
    const cards = await page.locator(`${PROCESS} li`).evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        const drawing = item.querySelector("[role=img]")!.getBoundingClientRect();
        const words = item.lastElementChild!.getBoundingClientRect();
        return { foot: box.bottom, drawn: drawing.bottom, top: words.top, end: words.bottom };
      }),
    );
    for (const card of cards) expect(card.top).toBeGreaterThanOrEqual(card.drawn + 31);
    const lowest = Math.max(...cards.map((card) => card.end));
    near(lowest, cards[0]!.foot - 16);
  });

  test("draws each drawing large and centred at the card's head", async ({ page }) => {
    for (const card of await page.locator(`${PROCESS} li`).all()) {
      const box = (await card.boundingBox())!;
      const drawing = (await card.locator("[role=img]").boundingBox())!;
      near(drawing.x + drawing.width / 2, box.x + box.width / 2);
      near(drawing.y, box.y + 16);
      expect(drawing.width).toBe(320);
      near(drawing.height, (320 * 440) / 480);
    }
  });

  // A card heading since 2026-12-12; it was 24px.
  test("sets the words left aligned, 16px in, 20px over 16px", async ({ page }) => {
    for (const card of await page.locator(`${PROCESS} li`).all()) {
      const box = (await card.boundingBox())!;
      const title = (await card.locator("h3").boundingBox())!;
      near(title.x, box.x + 16);
      await expect(card.locator("h3")).toHaveCSS("text-align", "start");
      await expect(card.locator("h3")).toHaveCSS("font-size", "20px");
      await expect(card.locator("p")).toHaveCSS("font-size", "16px");
    }
  });
});

// A process card at rest shows its drawing and its title, large, at its foot.
// Under a pointer the title glides up and comes down to its own size, and the
// step's line fades in under it a letter at a time (Shivanshu, 2026-12-19, in
// place of a box that grew over the cards and the features). The layout is the
// card with its line shown, and never moves.
test.describe("under a pointer, from lg", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "hover is a mouse concern");
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto(PAGE);
  });

  /** The card, the title as drawn, its place in the layout, and the line's. */
  const measure = (card: Locator) =>
    card.evaluate((el) => {
      const rect = (node: Element) => {
        const { x, y, width, height, bottom } = node.getBoundingClientRect();
        return { x, y, width, height, bottom };
      };
      return {
        card: rect(el),
        drawing: rect(el.querySelector("[role=img]")!),
        words: rect(el.lastElementChild!),
        place: rect(el.querySelector("h3")!),
        title: rect(el.querySelector("h3 > span > span")!),
        line: rect(el.querySelector("h3 + p")!),
      };
    });
  const letters = (card: Locator) => card.locator("h3 + p > [aria-hidden] > span");
  const opacities = (card: Locator) =>
    letters(card).evaluateAll((all) =>
      all.map((letter) => Number(getComputedStyle(letter).opacity)),
    );

  /** The title home in its place, at its own size. */
  const expectHome = (card: Locator) =>
    expect(async () => {
      const { title, place } = await measure(card);
      expect(title.y).toBeCloseTo(place.y, 0);
      expect(title.x).toBeCloseTo(place.x, 0);
      expect(title.height).toBeCloseTo(place.height, 0);
    }).toPass();

  /** The title at the card's foot, 1.6 times its size, its start where it was. */
  const expectAtFoot = (card: Locator, inlineStart: "left" | "right" = "left") =>
    expect(async () => {
      const { title, place, words } = await measure(card);
      expect(title.bottom).toBeCloseTo(words.bottom, 0);
      expect(title.height).toBeCloseTo(place.height * 1.6, 0);
      const start = (box: { x: number; width: number }) =>
        inlineStart === "left" ? box.x : box.x + box.width;
      expect(start(title)).toBeCloseTo(start(place), 0);
    }).toPass();

  test("turns no feature and no card over: grounds, words and drawings stay as they are", async ({
    page,
  }) => {
    const features = page.locator(`${FEATURES} h3`).locator("..");
    await expect(features).toHaveCount(9);
    const cards = [...(await features.all()), ...(await page.locator(`${PROCESS} li`).all())];
    const look = (card: Locator) =>
      card.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          ground: style.backgroundColor,
          cursor: style.cursor,
          box: getComputedStyle(el, "::before").content,
          colors: [...el.querySelectorAll("h3, p, svg")].map(
            (part) => getComputedStyle(part).color,
          ),
          filters: [...el.querySelectorAll("[role=img]")].map(
            (part) => getComputedStyle(part).filter,
          ),
        };
      });
    for (const card of cards) {
      await page.mouse.move(0, 0);
      const rest = await look(card);
      expect(rest.box).toBe("none");
      await card.hover();
      // Past the longest of the old turns (400ms).
      await page.waitForTimeout(450);
      expect(await look(card)).toEqual(rest);
    }
  });

  test("stands each title at its card's foot, 1.6 times its size, its line unseen", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    for (const card of await page.locator(`${PROCESS} li`).all()) {
      await card.scrollIntoViewIfNeeded();
      await expectAtFoot(card);
      const { title, card: box } = await measure(card);
      // 16px off the card's foot, and its frame's 1px.
      expect(Math.abs(title.bottom - (box.bottom - 17))).toBeLessThanOrEqual(1);
      expect(new Set(await opacities(card))).toEqual(new Set([0]));
    }
  });

  test("glides a title home under the pointer, writes its line, and goes back", async ({
    page,
  }) => {
    const cards = page.locator(`${PROCESS} li`);
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      await expectAtFoot(card);
      const rest = (await measure(card)).card;
      await card.hover();
      await expectHome(card);
      await expect.poll(async () => new Set(await opacities(card))).toEqual(new Set([1]));
      const home = await measure(card);
      expect(home.card).toEqual(rest);
      expect(home.title.bottom).toBeLessThanOrEqual(home.line.y);
      await page.mouse.move(0, 0);
      await expectAtFoot(card);
      expect(new Set(await opacities(card))).toEqual(new Set([0]));
      expect((await measure(card)).card).toEqual(rest);
    }
  });

  // Every transition held as it is made and stepped through by hand: the
  // title goes one way only, its letters come in the order they are read, and
  // none shows while the title is still over the line.
  test("is one glide, then the letters in order, none under the title", async ({ page }) => {
    const card = page.locator(`${PROCESS} li`).first();
    await card.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expectAtFoot(card);
    await page.evaluate(() => {
      document.addEventListener("transitionrun", () => {
        for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.pause();
      });
    });
    await card.hover();
    const frames = await card.evaluate((el) => {
      const all = document
        .getAnimations()
        .filter((a): a is CSSTransition => a instanceof CSSTransition);
      const title = el.querySelector("h3 > span > span")!;
      const line = el.querySelector("h3 + p")!;
      const written = [...line.querySelectorAll(":scope > [aria-hidden] > span")];
      const seen: { at: number; foot: number; height: number; line: number; on: number[] }[] = [];
      for (let at = 0; at <= 2_000; at += 20) {
        for (const t of all) t.currentTime = at;
        const box = title.getBoundingClientRect();
        seen.push({
          at,
          foot: box.bottom,
          height: box.height,
          line: line.getBoundingClientRect().top,
          on: written.map((letter) => Number(getComputedStyle(letter).opacity)),
        });
      }
      return seen;
    });
    for (const [index, frame] of frames.entries()) {
      const before = frames[index - 1];
      if (before) {
        expect(frame.foot, `at ${frame.at}ms`).toBeLessThanOrEqual(before.foot + 0.01);
        expect(frame.height, `at ${frame.at}ms`).toBeLessThanOrEqual(before.height + 0.01);
      }
      // In reading order: no letter is ahead of the one before it.
      expect(
        frame.on.every((value, at) => at === 0 || value <= frame.on[at - 1]! + 0.001),
        `at ${frame.at}ms`,
      ).toBe(true);
      // A letter that can be made out finds the title off its line.
      if (frame.on[0]! > 0.1) {
        expect(frame.foot, `at ${frame.at}ms`).toBeLessThanOrEqual(frame.line + 8);
      }
    }
    expect(new Set(frames[0]!.on)).toEqual(new Set([0]));
    expect(new Set(frames.at(-1)!.on)).toEqual(new Set([1]));
    // One at a time, not all at once: some frame has the first letter in and
    // the last still out.
    expect(frames.some(({ on }) => on[0] === 1 && on.at(-1) === 0)).toBe(true);
  });

  test("shows a keyboard the same, a card at a time", async ({ page }) => {
    const cards = page.locator(`${PROCESS} li`);
    // From the control before them, by the keyboard, so :focus-visible holds.
    await page.locator(FEATURES).getByRole("link", { name: "Book a site visit" }).focus();
    await page.keyboard.press("Tab");
    await expect(cards.first()).toBeFocused();
    await expectHome(cards.first());
    await expect.poll(async () => new Set(await opacities(cards.first()))).toEqual(new Set([1]));
    await page.keyboard.press("Tab");
    await expect(cards.nth(1)).toBeFocused();
    await expectHome(cards.nth(1));
    await expectAtFoot(cards.first());
  });

  // At 1.6 times its size a title could run over the drawing or out of its
  // card: the narrowest row of three, and both languages.
  for (const path of [PAGE, "/ar/solutions/cameras"]) {
    for (const width of [768, 1024, 1440]) {
      test(`keeps each title inside its card and clear of its drawing: ${path} at ${width}px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.mouse.move(0, 0);
        for (const card of await page.locator(`${PROCESS} li`).all()) {
          await card.scrollIntoViewIfNeeded();
          await expectAtFoot(card, path.startsWith("/ar") ? "right" : "left");
          const { title, drawing, card: box } = await measure(card);
          expect(title.y).toBeGreaterThanOrEqual(drawing.bottom);
          expect(title.x).toBeGreaterThanOrEqual(box.x);
          expect(title.x + title.width).toBeLessThanOrEqual(box.x + box.width);
        }
      });
    }
  }

  test("writes Arabic by the word, so its letters stay joined", async ({ page }) => {
    await page.goto("/ar/solutions/cameras");
    const card = page.locator(`${PROCESS} li`).first();
    const words = await letters(card).allTextContents();
    expect(words.length).toBeGreaterThan(3);
    for (const word of words) expect(word.trim().length).toBeGreaterThan(0);
    const said = await card.locator("h3 + p > span").first().textContent();
    expect(words.map((word) => word.trim()).join(" ")).toBe(said);
  });

  // The visitor's own pointer starts and stops the loop (WCAG 2.2.2): held
  // at rest, running under the pointer, held where it is once it leaves.
  test("loops a card's drawing only while the pointer is on it", async ({ page }) => {
    for (const card of await page.locator(`${PROCESS} li`).all()) {
      await card.scrollIntoViewIfNeeded();
      // Its run first, which needs the page hydrated, and then its end.
      await expect(card).toHaveAttribute("data-motion", "in");
      await expect.poll(() => runsLeft(card), { timeout: 6_000 }).toBe(0);
      expect(await loops(card)).toEqual(["paused"]);
      await card.hover();
      await expect.poll(() => loops(card)).toEqual(["running"]);
      const at = () =>
        card
          .locator("[data-part]")
          .evaluateAll((parts) =>
            parts
              .map(
                (part) => `${getComputedStyle(part).translate} ${getComputedStyle(part).opacity}`,
              )
              .join(),
          );
      const first = await at();
      await expect.poll(at).not.toBe(first);
      await page.mouse.move(0, 0);
      await expect.poll(() => loops(card)).toEqual(["paused"]);
      const held = await at();
      await page.waitForTimeout(300);
      expect(await at()).toBe(held);
    }
  });
});

/** The loops' play states on a card's drawing, each state once. */
const loops = (card: Locator) =>
  card.evaluate((el) => [
    ...new Set(
      el
        .getAnimations({ subtree: true })
        .filter((a) => (a as CSSAnimation).animationName?.endsWith("-loop"))
        .map((a) => a.playState),
    ),
  ]);

/** How many of a card's runs are still playing. */
const runsLeft = (card: Locator) =>
  card.evaluate(
    (el) =>
      el
        .getAnimations({ subtree: true })
        .filter(
          (a) => !(a as CSSAnimation).animationName?.endsWith("-loop") && a.playState === "running",
        ).length,
  );

// Each drawing plays its run once its card is on screen, and rests
// (Shivanshu, 2026-12-19): under five seconds with every delay and ease, so
// it needs no pause button (WCAG 2.2.2). On every device.
test.describe("the drawings' run", () => {
  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto(PAGE);
    await expectHydrated(page);
  });

  test("stands every drawing still until its card is on screen", async ({ page }) => {
    for (const card of await page.locator(`${PROCESS} li`).all()) {
      await expect(card).toHaveAttribute("data-motion", "");
      expect(await runsLeft(card)).toBe(0);
    }
  });

  test("plays each card's run once on screen, every part of it done in under five seconds", async ({
    page,
  }) => {
    // Read as each card arrives: a finished run leaves getAnimations(), and
    // from md the three cards arrive together.
    const cards = await page.locator(`${PROCESS} li`).all();
    for (const [index, card] of cards.entries()) {
      await card.scrollIntoViewIfNeeded();
      await expect(card).toHaveAttribute("data-motion", "in");
      const runs = await card.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => !(a as CSSAnimation).animationName?.endsWith("-loop"))
          .map((a) => ({
            part: (a.effect as KeyframeEffect).target!.getAttribute("data-part"),
            end: Number(a.effect!.getComputedTiming().endTime),
          })),
      );
      // Many parts, as Shivanshu asked, and each one's last frame, its
      // delay and its ease included, under five seconds from the start.
      expect(
        new Set(runs.map((run) => run.part)).size,
        `drawing ${index + 1}`,
      ).toBeGreaterThanOrEqual(6);
      for (const run of runs) expect(run.end, run.part!).toBeLessThan(5_000);
    }
    // Then rest. The five seconds are held above, from each run's own
    // start; this wait starts later and only needs it to end.
    for (const card of cards) {
      await expect.poll(() => runsLeft(card), { timeout: 8_000 }).toBe(0);
      expect(await loops(card)).toEqual(["paused"]);
    }
  });

  test("plays it again when the card comes back on screen", async ({ page }) => {
    const card = page.locator(`${PROCESS} li`).first();
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-motion", "in");
    await expect.poll(() => runsLeft(card), { timeout: 6_000 }).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(card).toHaveAttribute("data-motion", "");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-motion", "in");
    await expect.poll(() => runsLeft(card)).toBeGreaterThan(0);
  });
});

/** Every step's title drawn in its own place, every letter of its line shown. */
async function expectStanding(page: Page) {
  const steps = await page.locator(`${PROCESS} li`).evaluateAll((items) =>
    items.map((item) => {
      const title = item.querySelector("h3 > span > span")!.getBoundingClientRect();
      const place = item.querySelector("h3")!.getBoundingClientRect();
      const letters = [...item.querySelectorAll("h3 + p > [aria-hidden] > span")];
      return {
        // By their middles: unmoved, the title is inline, its box its glyphs'
        // and not its line's, so its height says nothing of its size.
        off: Math.abs(title.top + title.bottom - place.top - place.bottom) / 2,
        moved: [...item.querySelectorAll("h3 span")].map((part) => {
          const { translate, scale } = getComputedStyle(part);
          return `${translate} ${scale}`;
        }),
        letters: letters.length,
        shown: letters.filter((letter) => getComputedStyle(letter).opacity === "1").length,
      };
    }),
  );
  expect(steps).toHaveLength(3);
  for (const step of steps) {
    expect(step.off).toBeLessThan(1);
    expect(step.moved).toEqual(["none none", "none none"]);
    expect(step.letters).toBeGreaterThan(20);
    expect(step.shown).toBe(step.letters);
  }
}

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("never moves a drawing's part, on screen, under the pointer or not", async ({
    page,
    isMobile,
  }) => {
    await page.goto(PAGE);
    await expectHydrated(page);
    const card = page.locator(`${PROCESS} li`).first();
    await card.scrollIntoViewIfNeeded();
    if (!isMobile) await card.hover();
    await expect(card).toHaveAttribute("data-motion", "");
    const parts = page.locator(`${PROCESS} [data-part]`);
    expect(await parts.count()).toBeGreaterThan(40);
    for (const part of await parts.all()) {
      await expect(part).toHaveCSS("animation-name", "none");
    }
  });

  test("stands every title in its place with its line under it, no pointer needed", async ({
    page,
  }) => {
    await page.goto(PAGE);
    await expectStanding(page);
  });
});

// A finger has no hover: every title stands in its place with its line under
// it, and nothing loops.
test.describe("on a touch screen", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's");

  test("shows every step's line, and a tap neither moves a title nor loops a drawing", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await page.goto(PAGE);
    const card = page.locator(`${PROCESS} li`).first();
    await card.locator("h3").tap();
    await expect(card).toHaveAttribute("data-motion", "in");
    await expect.poll(() => runsLeft(card), { timeout: 6_000 }).toBe(0);
    await expectStanding(page);
    await expect(card).toHaveCSS("background-color", "rgb(248, 245, 240)");
    expect(await loops(card)).toEqual(["paused"]);
  });
});

test.describe("the logo over the picture, from lg", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the bar at rest is the desktop's");
  test.use({ viewport: { width: 1440, height: 900 } });

  const logo = (page: Page) => header(page).getByRole("link", { name: "Smarthaus, home" });
  const LINEN = "rgb(240, 233, 221)"; // brown-100
  const ESPRESSO = "rgb(20, 17, 14)"; // brown-900, the ink on every other page

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
  });

  test("is brown-100 on the picture, while the links and button keep the dark ink", async ({
    page,
  }) => {
    await page.goto(PAGE);
    await expect(logo(page)).toHaveCSS("color", LINEN);
    await expect(header(page).getByRole("link", { name: "About" })).toHaveCSS("color", ESPRESSO);
  });

  test("goes dark again on the glass, once the bar has shrunk", async ({ page }) => {
    await page.goto(PAGE);
    await expectHydrated(page);
    await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
    await expect(header(page)).toHaveAttribute("data-stuck", "true");
    // Both lockups: they cross-fade as the bar shrinks, so both are shown for
    // a moment, and neither may be light on the glass.
    const lockups = header(page).locator('a[aria-label="Smarthaus, home"]');
    await expect(lockups).toHaveCount(2);
    await expect(lockups.first()).toHaveCSS("color", ESPRESSO);
    await expect(lockups.last()).toHaveCSS("color", ESPRESSO);
  });

  test("stays dark on a page with no picture under it", async ({ page }) => {
    await page.goto("/about");
    await expect(logo(page)).toHaveCSS("color", ESPRESSO);
  });

  // The shade across the picture's top (Solution.module.scss). Without it the
  // logo read about 2:1 on audio, garage and the wall controller (2026-11-15).
  // A logo is exempt from 1.4.3 and 1.4.11, so this holds it to the 3:1 of a
  // graphic by choice. axe cannot see through a picture, so it is measured:
  // the ground under the logo's box, the bar hidden, against brown-100.
  // Hidden by opacity, not visibility: the lockups set visibility: visible
  // for their cross-fade, which beats a hidden parent, so the logo's own
  // light pixels were measured as ground (found 2026-12-04, at 2.6:1 on a
  // ground that measures 5.3:1 alone).
  for (const slug of Object.keys(SOLUTION_PAGES)) {
    test(`stands 3:1 or better on its ground: ${slug}`, async ({ page }) => {
      await page.goto(`/solutions/${slug}`);
      const picture = page.locator("[data-solution-picture] img");
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBeGreaterThan(0);
      const box = (await logo(page).boundingBox())!;
      await header(page).evaluate((el) => (el.style.opacity = "0"));
      const png = await page.screenshot({ clip: box, scale: "device" });
      const ground = await page.evaluate(async (b64) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        const linear = (v: number) => {
          const c = v / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        let sum = 0;
        for (let i = 0; i < data.length; i += 4)
          sum +=
            0.2126 * linear(data[i]!) +
            0.7152 * linear(data[i + 1]!) +
            0.0722 * linear(data[i + 2]!);
        return sum / (data.length / 4);
      }, png.toString("base64"));
      // brown-100, (240, 233, 221), in linear light.
      const ratio = (0.8202 + 0.05) / (ground + 0.05);
      expect(ratio, `${slug} at ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
    });
  }
});

test.describe("its layout on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's");

  test("spans the screen with the picture, the copy under it", async ({ page }) => {
    await page.goto(PAGE);
    const width = page.viewportSize()!.width;
    const picture = (await page.locator("[data-solution-picture]").boundingBox())!;
    expect(picture.x).toBe(0);
    expect(picture.width).toBe(width);
    const title = (await page.locator("h1").boundingBox())!;
    expect(title.y).toBeGreaterThan(picture.y + picture.height);
  });

  test("stacks the features in one column", async ({ page }) => {
    await page.goto(PAGE);
    const xs = await page
      .locator(`${FEATURES} h3`)
      .evaluateAll((titles) =>
        titles.slice(0, 9).map((t) => Math.round(t.getBoundingClientRect().x)),
      );
    expect(new Set(xs).size).toBe(1);
  });

  test("stacks the process's cards in one column, each drawing inside its card", async ({
    page,
  }) => {
    await page.goto(PAGE);
    const cards = await page.locator(`${PROCESS} li`).evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        const drawing = item.querySelector("[role=img]")!.getBoundingClientRect();
        return {
          x: Math.round(box.x),
          top: box.top,
          bottom: box.bottom,
          inside: drawing.left >= box.left && drawing.right <= box.right,
        };
      }),
    );
    expect(new Set(cards.map((card) => card.x)).size).toBe(1);
    cards.slice(1).forEach((card, index) => {
      expect(card.top).toBeGreaterThan(cards[index]!.bottom);
    });
    expect(cards.every((card) => card.inside)).toBe(true);
  });
});

test.describe("the opening, from the Solutions menu", () => {
  test.describe("from lg", () => {
    test.skip(({ isMobile }) => Boolean(isMobile), "the panel is the desktop's");
    test.use({ viewport: { width: 1440, height: 900 } });

    async function openMenuOn(page: Page, cameras = true) {
      await trigger(page).hover();
      await expect(header(page)).toHaveAttribute("data-menu", /hover/);
      const link = panel(page).getByRole("link", { name: cameras ? "Cameras" : "Lighting" });
      await link.hover();
      await expect(link).toHaveAttribute("data-shown", "true");
      return link;
    }

    test.beforeEach(async ({ page }) => {
      await watchTransitions(page);
      await withConsentDecided(page);
      await page.goto("/about");
      await expectHydrated(page);
    });

    // Shivanshu, 2026-11-15: every solution in the menu has a page.
    test("links every solution to its own page", async ({ page }) => {
      // The panel is shut, and out of the accessibility tree while it is.
      for (const { id, label } of SITE_SETTINGS.solutionsMenu.items) {
        await expect(
          panel(page).getByRole("link", { name: label, exact: true, includeHidden: true }),
        ).toHaveAttribute("href", `/solutions/${id}`);
      }
    });

    test("warms the page's picture when the pointer reaches the link", async ({ page }) => {
      await openMenuOn(page);
      await expect(
        page.locator(
          'head link[rel=preload][as=image][imagesizes="(min-width: 64rem) 50vw, 100vw"]',
        ),
      ).toHaveCount(1);
    });

    test("grows the picture into the page in one view transition", async ({ page }) => {
      const link = await openMenuOn(page);
      await link.click();
      await expect(page).toHaveURL(PAGE);
      await expect(page.locator("h1")).toHaveText(TITLE);
      await expect.poll(() => transitions(page)).toEqual([{ ready: true, finished: true }]);
    });

    test("leaves nothing named and closes the menu once it lands", async ({ page }) => {
      const link = await openMenuOn(page);
      await link.click();
      await expect.poll(async () => (await transitions(page))[0]?.finished).toBe(true);
      await expectSettled(page);
      await expect(panel(page)).toHaveCSS("visibility", "hidden");
    });

    // Shivanshu, 2026-11-15: the picture grows over the page opened from,
    // which gives way near the end, and the bar stays above both.
    test("holds the page under the picture, and the bar still above it", async ({ page }) => {
      const link = await openMenuOn(page);
      await link.click();
      await expect.poll(async () => (await transitions(page))[0]?.finished).toBe(true);
      const layers = await page.evaluate(
        () => (window as unknown as { __layers: { bar: string; animations: string[] } }).__layers,
      );
      expect(layers.animations).toEqual(
        expect.arrayContaining([
          "::view-transition-old(root) solution-page-out",
          "::view-transition-new(root) solution-page-in",
        ]),
      );
      // Under its own name, not a module's renaming of it, and held still.
      expect(layers.bar).toBe("solution-nav");
      expect(layers.animations.filter((a) => a.includes("solution-nav"))).toEqual([]);
    });

    test("is a soft navigation: the page is not loaded again", async ({ page }) => {
      await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true));
      const link = await openMenuOn(page);
      await link.click();
      await expect(page).toHaveURL(PAGE);
      expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(
        true,
      );
    });

    test("opens from the menu's picture too", async ({ page }) => {
      await openMenuOn(page);
      await panel(page).locator("[data-solutions-media]").click();
      await expect(page).toHaveURL(PAGE);
      await expect.poll(async () => (await transitions(page)).length).toBe(1);
    });

    // The opening for a solution with no page (a plain navigation) is the
    // unit tests' since 2026-11-15: no item in the seeded menu lacks a page.
    test("opens another solution the same way: lighting", async ({ page }) => {
      const link = await openMenuOn(page, false);
      await link.click();
      await expect(page).toHaveURL("/solutions/lighting");
      await expect(page.locator("h1")).toHaveText(SOLUTION_PAGES.lighting!.title);
      await expect.poll(() => transitions(page)).toEqual([{ ready: true, finished: true }]);
    });

    test("is a plain navigation under reduced motion", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const link = await openMenuOn(page);
      await link.click();
      await expect(page).toHaveURL(PAGE);
      await expect(page.locator("h1")).toHaveText(TITLE);
      expect(await transitions(page)).toEqual([]);
    });

    test("lands with the logo brown-100 over the picture", async ({ page }) => {
      const link = await openMenuOn(page);
      await link.click();
      await expect.poll(async () => (await transitions(page))[0]?.finished).toBe(true);
      await expect(header(page).getByRole("link", { name: "Smarthaus, home" })).toHaveCSS(
        "color",
        "rgb(240, 233, 221)",
      );
    });

    test("passes axe once it has landed", async ({ page }) => {
      const link = await openMenuOn(page);
      await link.click();
      await expect.poll(async () => (await transitions(page))[0]?.finished).toBe(true);
      await expectAccessible(page);
    });
  });

  test.describe("below lg", () => {
    test.skip(({ isMobile }) => !isMobile, "the phone menu");

    test.beforeEach(async ({ page }) => {
      await watchTransitions(page);
      await withConsentDecided(page);
      await page.goto("/about");
      await expectHydrated(page);
    });

    async function openSolutions(page: Page) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("button", { name: "Close menu" })).toBeVisible();
      await trigger(page).tap();
      await expect(header(page)).toHaveAttribute("data-sub", "true");
    }

    test("opens cameras from the phone menu, and closes the menu behind it", async ({ page }) => {
      await openSolutions(page);
      await header(page).getByRole("link", { name: "Cameras" }).filter({ visible: true }).tap();
      await expect(page).toHaveURL(PAGE);
      await expect(page.locator("h1")).toHaveText(TITLE);
      await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
      await expect(header(page)).not.toHaveAttribute("data-open", /.*/);
    });

    test("leaves nothing named once it lands", async ({ page }) => {
      await openSolutions(page);
      await header(page).getByRole("link", { name: "Cameras" }).filter({ visible: true }).tap();
      await expect(page).toHaveURL(PAGE);
      await expect
        .poll(async () => {
          const log = await transitions(page);
          return log.length === 0 || log.every((entry) => entry.finished || entry.error);
        })
        .toBe(true);
      await expectSettled(page);
    });

    test("closes the menu behind any link it follows", async ({ page }) => {
      await page.getByRole("button", { name: "Open menu" }).click();
      await header(page).getByRole("link", { name: "Packages", exact: true }).tap();
      await expect(page).toHaveURL("/packages");
      await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    });
  });
});

// Shivanshu, 2026-12-19: the questions section had no way on to the FAQ page,
// then had one as a line of underlined text. It is the site's own button, after
// the answers: from lg at the section's foot, on the title's side.
test.describe("solution pages: the way on to every question", () => {
  for (const [path, name, to] of [
    [PAGE, "All questions", "/faq"],
    ["/ar/solutions/cameras", "كل الأسئلة", "/ar/faq"],
  ] as const) {
    test(`${path} ends its questions on a button to ${to}`, async ({ page }) => {
      await page.goto(path);
      const faqs = page.locator('section[aria-labelledby="solution-faqs"]');
      const button = faqs.getByRole("link", { name, exact: true });
      await expect(button).toHaveAttribute("href", to);
      await expectFaqButton(button, page);
      await button.click();
      await expect(page).toHaveURL(to);
    });
  }
});

// Drawn in the page since 2026-12-19, so e2e/alt-text.spec.ts, which reads
// <img>, no longer sees them: each is one named picture, its parts hidden, so a
// screen reader hears it once in either language.
test.describe("the process drawings' names", () => {
  for (const [path, locale] of [
    [PAGE, "en"],
    ["/ar/solutions/cameras", "ar"],
  ] as const) {
    test(`${path} names each drawing once, in its own language`, async ({ page }) => {
      await page.goto(path);
      const drawings = page.locator(`${PROCESS} li [role=img]`);
      // In the steps' order, as SolutionPage's PROCESS_DRAWINGS (not imported:
      // it brings the page's stylesheet with it).
      const files = Object.keys(DRAWINGS);
      await expect(drawings).toHaveCount(files.length);
      for (const [index, file] of files.entries()) {
        const drawing = drawings.nth(index);
        await expect(drawing).toHaveAccessibleName(altFor(file, locale));
        await expect(drawing.locator("svg")).toHaveAttribute("aria-hidden", "true");
      }
    });
  }
});
