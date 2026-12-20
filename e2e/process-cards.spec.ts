import { HOME_PAGE } from "../sanity/seed/home-page";
import DRAWINGS from "../src/components/ProcessCards/drawings.json";
import { altFor } from "../src/lib/picture-alt";
import { expectAccessible, expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * Visit, install, maintain: three cards over their drawings, above the
 * homepage's hardware carousel (Shivanshu, 2026-12-20). They were on every
 * solution page from 2026-11-16 until then, and these checks with them.
 */
const CARDS = 'section[aria-labelledby="process-cards"]';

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

test("shows its three steps, each under its own drawing, drawn in the page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(`${CARDS} h2`)).toHaveText(HOME_PAGE.processCards.heading);
  await expect(page.locator(`${CARDS} li h3`)).toHaveText(
    HOME_PAGE.processCards.steps.map((step) => step.title),
  );
  // Inline since 2026-12-19, so their parts can move: nothing to fetch.
  const drawings = page.locator(`${CARDS} li [role=img]`);
  await expect(drawings).toHaveCount(3);
  await expect(page.locator(`${CARDS} img`)).toHaveCount(0);
  for (const drawing of await drawings.all()) {
    await drawing.scrollIntoViewIfNeeded();
    await expect(drawing.locator("svg")).toBeVisible();
    expect((await drawing.locator("svg").boundingBox())!.height).toBeGreaterThan(100);
  }
});

// The browser skips them until they are near (content-visibility), so the box
// must already be the drawing's, or the page would move as they came.
test("keeps each drawing's place before it is drawn", async ({ page }) => {
  await withConsentDecided(page);
  await page.goto("/");
  await expectHydrated(page);
  const heights = () =>
    page
      .locator(`${CARDS} li, ${CARDS} li [role=img]`)
      .evaluateAll((boxes) => boxes.map((box) => Math.round(box.getBoundingClientRect().height)));
  const before = await heights();
  expect(Math.min(...before)).toBeGreaterThan(100);
  await page.locator(`${CARDS} li`).last().scrollIntoViewIfNeeded();
  await expect(page.locator(`${CARDS} li svg`).last()).toBeVisible();
  expect(await heights()).toEqual(before);
});

// The same three stood on all eight, where they said nothing of the solution.
test("are on no solution page any more", async ({ page }) => {
  await page.goto("/solutions/cameras");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("[data-motion]")).toHaveCount(0);
});

// Scanned at rest. The drawings play for most of five seconds, which is as long
// as the scan waits for a page to settle: begun a moment into that wait, they
// outlasted it on a slow runner; begun after it, they were scanned mid-run.
test("passes axe", async ({ page }) => {
  await withConsentDecided(page);
  await page.goto("/");
  await expectHydrated(page);
  await page.locator(CARDS).scrollIntoViewIfNeeded();
  await expect(page.locator(`${CARDS} [data-motion="in"]`)).not.toHaveCount(0);
  await expect.poll(() => runsLeft(page.locator(CARDS)), { timeout: 8_000 }).toBe(0);
  await expectAccessible(page, { include: CARDS });
});

test.describe("the layout, from lg", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "the row is the desktop's");
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
  });

  const near = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1.5);

  // 2026-12-12: at the start, like every section title but the closing bands;
  // centred from 2026-11-16.
  test("sets the process's heading and its line at the start, over the first card", async ({
    page,
  }) => {
    const card = (await page.locator(`${CARDS} li`).first().boundingBox())!;
    for (const part of ["h2", "h2 + p"]) {
      const box = (await page.locator(`${CARDS} ${part}`).boundingBox())!;
      near(box.x, card.x);
      await expect(page.locator(`${CARDS} ${part}`)).toHaveCSS("text-align", "start");
    }
  });

  test("sets the three cards in one row, one height, every title level", async ({ page }) => {
    const cards = await page.locator(`${CARDS} li`).evaluateAll((items) =>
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
    const cards = await page.locator(`${CARDS} li`).evaluateAll((items) =>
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
    for (const card of await page.locator(`${CARDS} li`).all()) {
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
    for (const card of await page.locator(`${CARDS} li`).all()) {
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
    await page.goto("/");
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

  test("turns no card over: grounds, words and drawings stay as they are", async ({ page }) => {
    const cards = await page.locator(`${CARDS} li`).all();
    expect(cards).toHaveLength(3);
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
    for (const card of await page.locator(`${CARDS} li`).all()) {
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
    const cards = page.locator(`${CARDS} li`);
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
    const card = page.locator(`${CARDS} li`).first();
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
    const cards = page.locator(`${CARDS} li`);
    // Off the second card and back to the first by the keyboard, so
    // :focus-visible holds.
    await cards.nth(1).focus();
    await page.keyboard.press("Shift+Tab");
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
  for (const path of ["/", "/ar"]) {
    for (const width of [768, 1024, 1440]) {
      test(`keeps each title inside its card and clear of its drawing: ${path} at ${width}px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.mouse.move(0, 0);
        for (const card of await page.locator(`${CARDS} li`).all()) {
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
    await page.goto("/ar");
    const card = page.locator(`${CARDS} li`).first();
    const words = await letters(card).allTextContents();
    expect(words.length).toBeGreaterThan(3);
    for (const word of words) expect(word.trim().length).toBeGreaterThan(0);
    const said = await card.locator("h3 + p > span").first().textContent();
    expect(words.map((word) => word.trim()).join(" ")).toBe(said);
  });

  // The visitor's own pointer starts and stops the loop (WCAG 2.2.2): held
  // at rest, running under the pointer, held where it is once it leaves.
  test("loops a card's drawing only while the pointer is on it", async ({ page }) => {
    for (const card of await page.locator(`${CARDS} li`).all()) {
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

// Each drawing plays its run once its card is on screen, and rests
// (Shivanshu, 2026-12-19): under five seconds with every delay and ease, so
// it needs no pause button (WCAG 2.2.2). On every device.
test.describe("the drawings' run", () => {
  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
  });

  test("stands every drawing still until its card is on screen", async ({ page }) => {
    for (const card of await page.locator(`${CARDS} li`).all()) {
      await expect(card).toHaveAttribute("data-motion", "");
      expect(await runsLeft(card)).toBe(0);
    }
  });

  test("plays each card's run once on screen, every part of it done in under five seconds", async ({
    page,
  }) => {
    // Read as each card arrives: a finished run leaves getAnimations(), and
    // from md the three cards arrive together.
    const cards = await page.locator(`${CARDS} li`).all();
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

  // Until 2026-12-20 a card under half on screen counted as gone, so its
  // drawing stopped short and began again each time the scroll crossed the half.
  test("plays on at the screen's edge, and starts over only once the card has left", async ({
    page,
  }) => {
    const card = page.locator(`${CARDS} li`).first();
    /** Scrolls until this share of the card, from its head, is on screen. */
    const show = (share: number) =>
      card.evaluate(async (el, part) => {
        const box = el.getBoundingClientRect();
        const top = scrollY + box.top - innerHeight + box.height * part;
        window.scrollTo({ top, behavior: "instant" });
        // Two frames: the observer has looked again by the second.
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      }, share);
    await show(0.6);
    await expect(card).toHaveAttribute("data-motion", "in");
    // Counts every part of the drawing cut short mid-run.
    await card.evaluate((el) => {
      let cut = 0;
      el.dataset["cut"] = "0";
      el.addEventListener("animationcancel", () => (el.dataset["cut"] = String(++cut)));
    });
    for (const share of [0.3, 0.6, 0.3, 0.6]) {
      await show(share);
      await expect(card).toHaveAttribute("data-motion", "in");
    }
    await expect(card).toHaveAttribute("data-cut", "0");
    await show(-0.1);
    await expect(card).toHaveAttribute("data-motion", "");
  });

  test("plays it again when the card comes back on screen", async ({ page }) => {
    const card = page.locator(`${CARDS} li`).first();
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
  const steps = await page.locator(`${CARDS} li`).evaluateAll((items) =>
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
    await page.goto("/");
    await expectHydrated(page);
    const card = page.locator(`${CARDS} li`).first();
    await card.scrollIntoViewIfNeeded();
    if (!isMobile) await card.hover();
    await expect(card).toHaveAttribute("data-motion", "");
    const parts = page.locator(`${CARDS} [data-part]`);
    expect(await parts.count()).toBeGreaterThan(40);
    for (const part of await parts.all()) {
      await expect(part).toHaveCSS("animation-name", "none");
    }
  });

  test("stands every title in its place with its line under it, no pointer needed", async ({
    page,
  }) => {
    await page.goto("/");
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
    await page.goto("/");
    const card = page.locator(`${CARDS} li`).first();
    await card.locator("h3").tap();
    await expect(card).toHaveAttribute("data-motion", "in");
    await expect.poll(() => runsLeft(card), { timeout: 6_000 }).toBe(0);
    await expectStanding(page);
    await expect(card).toHaveCSS("background-color", "rgb(248, 245, 240)");
    expect(await loops(card)).toEqual(["paused"]);
  });

  test("stacks the process's cards in one column, each drawing inside its card", async ({
    page,
  }) => {
    await page.goto("/");
    const cards = await page.locator(`${CARDS} li`).evaluateAll((items) =>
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

// Drawn in the page since 2026-12-19, so e2e/alt-text.spec.ts, which reads
// <img>, no longer sees them: each is one named picture, its parts hidden, so a
// screen reader hears it once in either language.
test.describe("the process drawings' names", () => {
  for (const [path, locale] of [
    ["/", "en"],
    ["/ar", "ar"],
  ] as const) {
    test(`${path} names each drawing once, in its own language`, async ({ page }) => {
      await page.goto(path);
      const drawings = page.locator(`${CARDS} li [role=img]`);
      // In the steps' order, as ProcessCards' PROCESS_DRAWINGS (not imported:
      // it brings the section's stylesheet with it).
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
