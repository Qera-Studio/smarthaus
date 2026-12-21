import { expect, test, type Page } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { line, mailFor, sentMail } from "./mail";
import { BRANDS, DRIFT_RUNS } from "../src/components/HomeHero/brands";

/**
 * The homepage hero in a browser, on all three devices: the strip drifts,
 * slows to a crawl under the pointer, stops under focus and on the pause
 * button, has one label in the pointer's place that says the card under it
 * (each card's own tag is for keyboard focus and a touch screen), and never
 * moves under reduced motion.
 * The unit suite pins the markup; this pins the CSS.
 */

const hero = (page: Page) => page.locator("section[data-hero]");
const strip = (page: Page) => page.locator("[data-hero-strip]");
const track = (page: Page) => strip(page).locator("> div").first();
const cards = (page: Page) => strip(page).locator("ul:not([data-copy]) > li");
const tagOf = (page: Page, index: number) => cards(page).nth(index).locator("[data-tag]");
/** The strip's one label (StripControls, 2026-12-21), and all it is saying now. */
const label = (page: Page) => page.locator("[data-strip-label]");
const said = (page: Page) =>
  label(page).evaluate(
    (el) => el.firstElementChild!.textContent! + el.querySelector("[data-now]")!.textContent!,
  );
const pause = (page: Page) => page.getByRole("button", { name: "Pause the images" });

/**
 * Bring the whole strip on screen. Since 2026-11-14 only its top shows above
 * the fold, so a test that hovers or drags a card scrolls to it first, then
 * puts the drift back to its start, where the cards are as a test expects them.
 */
async function showStrip(page: Page) {
  const moved = await page.evaluate(() => {
    const box = document.querySelector("[data-hero-strip]")!.getBoundingClientRect();
    if (box.bottom <= innerHeight) return false;
    // Rounded up: the strip's bottom is fractional and the page scrolls by
    // whole pixels, rounding down, which left it 0.188px below a 1280x720
    // screen and no card wholly on it (2026-12-13).
    scrollTo(0, scrollY + Math.ceil(box.bottom - innerHeight));
    return true;
  });
  if (!moved) return;
  await track(page).evaluate((el) => {
    for (const animation of el.getAnimations()) animation.currentTime = 0;
  });
}

/**
 * Hover a card by coordinates: hover() waits for a still element, and this
 * one moves. Near the card's top, clear of the consent banner in the bottom
 * corner, and kept on screen: the cards are wide enough that the third
 * one's centre can sit past the right edge.
 */
async function hoverCard(page: Page, index: number) {
  await showStrip(page);
  const box = (await cards(page).nth(index).boundingBox())!;
  const width = page.viewportSize()!.width;
  const x = Math.min(box.x + box.width / 2, width - 8);
  await page.mouse.move(Math.max(x, box.x + 8), box.y + box.height * 0.2);
}

/**
 * Press the pause button as a person would: bring it on screen, let the page
 * answer that scroll, then press. Any scroll shows Back to top, which on a
 * phone with the cookie banner up floats mid-screen at the right, where the
 * pause button lands. Pressed at once, Back to top faded in between the press
 * and the release: the press went down on one button and up on the other, and
 * the click reached neither (2 runs in 10 on iPhone 17, found 2026-11-20).
 * Pressed after it, Playwright's own check sees anything over the button and
 * scrolls again.
 */
async function pressPause(page: Page) {
  await pause(page).scrollIntoViewIfNeeded();
  if (await page.evaluate(() => scrollY > 0)) {
    await expect(page.locator('button[aria-label="Back to top"]')).not.toHaveAttribute("inert");
  }
  await pause(page).click();
}

/** The drift's own rate: under a pointer it eases to a crawl (StripControls, HOVER_RATE). */
const rate = (page: Page) =>
  track(page).evaluate((el) => el.getAnimations()[0]?.playbackRate ?? null);
const CRAWL = 0.08;

/** The middle of an element's box. */
async function middle(locator: import("@playwright/test").Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The card at a point of the screen: its place in its list, its words, and whether it is a copy's. */
const under = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      const li = document.elementFromPoint(px!, py!)!.closest("li")!;
      return {
        index: [...li.parentElement!.children].indexOf(li),
        words: li.querySelector("[data-tag]")!.textContent!,
        copy: li.parentElement!.hasAttribute("data-copy"),
      };
    },
    [x, y],
  );

/** One frame of the label, beside where the mouse was in it. */
type Frame = {
  open: boolean;
  opacity: number;
  /** The mouse is within the label's box. */
  inside: boolean;
  /** The words that stay: what they are, that their text is the one it began with, and their place from the mouse. */
  kept: string;
  same: boolean;
  x: number;
  y: number;
  width: number;
  words: string;
  /** Both slots, the name coming in and the one going out. */
  slots: { now: boolean; words: string; opacity: number; rise: number }[];
  cursor: string;
};

/**
 * Watches the label a frame at a time from here on, in the page, since what is
 * asked is that no frame shows it shut, off the mouse, or its first word
 * moved. Returns what hands over the frames so far.
 */
async function watchLabel(page: Page): Promise<() => Promise<Frame[]>> {
  await page.evaluate(() => {
    const [box, strip] = ["[data-strip-label]", "[data-hero-strip]"].map((it) =>
      document.querySelector<HTMLElement>(it)!,
    );
    const kept = box!.firstElementChild!;
    const seen: unknown[] = [];
    let mouse: { x: number; y: number } | null = null;
    let text: Node | null = null;
    addEventListener("pointermove", (e) => (mouse = { x: e.clientX, y: e.clientY }), true);
    const read = () => {
      requestAnimationFrame(read);
      if (!mouse || !kept.firstChild) return;
      text ??= kept.firstChild;
      const r = box!.getBoundingClientRect();
      const word = document.createRange();
      word.selectNodeContents(kept);
      const at = word.getBoundingClientRect();
      const style = getComputedStyle(box!);
      seen.push({
        open: box!.hasAttribute("data-on"),
        opacity: Number(style.opacity),
        inside: mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom,
        kept: kept.textContent,
        same: kept.firstChild === text,
        x: at.x - mouse.x,
        y: at.y - mouse.y,
        width: r.width,
        words: kept.textContent! + box!.querySelector("[data-now]")!.textContent!,
        slots: Array.from(box!.querySelectorAll("span span"), (slot) => ({
          now: slot.hasAttribute("data-now"),
          words: slot.textContent,
          opacity: Number(getComputedStyle(slot).opacity),
          rise: slot.getBoundingClientRect().y - r.y,
        })),
        cursor: getComputedStyle(strip!).cursor,
      });
    };
    requestAnimationFrame(read);
    (window as unknown as { labelFrames: unknown[] }).labelFrames = seen;
  });
  return () =>
    page.evaluate(() => (window as unknown as { labelFrames: Frame[] }).labelFrames.splice(0));
}

/** What a run of frames said, each label once, in order. */
const heard = (frames: Frame[]) =>
  frames.map((frame) => frame.words).filter((it, i, all) => it !== all[i - 1]);

/** That no frame shut the label, faded it, let it off the mouse or gave the pointer back. */
function expectNeverLetGo(frames: Frame[]) {
  expect(frames.length).toBeGreaterThan(5);
  expect(frames.filter((frame) => !frame.open || !frame.inside)).toEqual([]);
  expect(Math.min(...frames.map((frame) => frame.opacity))).toBe(1);
  expect(new Set(frames.map((frame) => frame.cursor))).toEqual(new Set(["none"]));
}

/** That the words the labels share stood still against the mouse, the same text throughout. */
function expectStill(frames: Frame[], word: string) {
  expect(new Set(frames.map((frame) => frame.kept))).toEqual(new Set([word]));
  expect(frames.every((frame) => frame.same)).toBe(true);
  for (const axis of ["x", "y"] as const) {
    const at = frames.map((frame) => frame[axis]);
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.5);
  }
}

/** The track's offset now and a little later: equal means it is not moving. */
async function drift(page: Page): Promise<[string, string]> {
  const read = () => track(page).evaluate((el) => getComputedStyle(el).translate);
  const first = await read();
  await page.waitForTimeout(600);
  return [first, await read()];
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("passes axe, does not overflow, and has no em dash", async ({ page }) => {
  await expectAccessible(page, { include: "section[data-hero]" });
  await expectNoHorizontalOverflow(page);
  await expectNoEmDash(hero(page));
});

test("the h1 is the first thing in the hero, above the strip", async ({ page }) => {
  // The title 2.2.0 gave back (Shivanshu, 2026-12-14): it reads the seed's
  // wording, so it passes once the ci dataset is re-seeded at 2.2.0's merge.
  const title = page.getByRole("heading", { level: 1, name: "Smart home at your fingertips" });
  await expect(title).toBeVisible();
  const titleBox = await title.boundingBox();
  const stripBox = await strip(page).boundingBox();
  expect(titleBox!.y + titleBox!.height).toBeLessThan(stripBox!.y);
});

test("the strip runs edge to edge", async ({ page }) => {
  const box = await strip(page).boundingBox();
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(Math.round(box!.x)).toBe(0);
  expect(Math.round(box!.width)).toBeGreaterThanOrEqual(width);
});

test("the strip drifts right to left on its own", async ({ page }) => {
  const [before, after] = await drift(page);
  expect(before).not.toBe(after);
  // Leftward: the offset only ever grows more negative.
  expect(parseFloat(after)).toBeLessThan(parseFloat(before));
});

test("the pause button stops it, and a second press starts it again", async ({ page }) => {
  // Move the pointer off the strip first, so hover is not what stops it.
  await page.mouse.move(0, 0);
  await pressPause(page);
  await page.mouse.move(0, 0);
  await expect(pause(page)).toHaveAttribute("aria-pressed", "true");
  const [a, b] = await drift(page);
  expect(a).toBe(b);
  await pressPause(page);
  await page.mouse.move(0, 0);
  const [c, d] = await drift(page);
  expect(c).not.toBe(d);
});

test("keyboard focus on a card stops the strip and shows its tag in the middle", async ({
  page,
}) => {
  // Hydrated first: StripControls takes the strip's animation over when it
  // mounts, and a focus before that read a strip reset to its start as a
  // drift (iPhone 17 in CI, 2026-11-02).
  await expectHydrated(page);
  const link = cards(page).first().getByRole("link");
  await page.keyboard.press("Shift");
  await link.focus();
  await expect(tagOf(page, 0)).toHaveCSS("opacity", "1");
  const [a, b] = await drift(page);
  expect(a).toBe(b);
  const tag = await middle(tagOf(page, 0));
  const card = await middle(cards(page).first());
  expect(Math.abs(tag.x - card.x)).toBeLessThan(1.5);
  expect(Math.abs(tag.y - card.y)).toBeLessThan(1.5);
});

test("each card's CTA leads to its own solution page", async ({ page }) => {
  const link = cards(page).nth(2).getByRole("link", { name: "View cameras" });
  await link.focus();
  await link.press("Enter");
  await expect(page).toHaveURL(/\/solutions\/cameras$/);
});

test("the title, email field, proofs, marks, pause button and strip read top to bottom", async ({
  page,
}) => {
  // 2026-11-14: the email field took the two CTAs' place, and the makers'
  // marks run between the proofs and the strip.
  const order = [
    page.getByRole("heading", { level: 1 }),
    hero(page).getByRole("textbox", { name: "Email" }),
    proofs(page).first(),
    page.getByRole("list", { name: "Brands we work with" }),
    pause(page),
    strip(page),
  ];
  const tops = [];
  for (const locator of order) tops.push((await locator.boundingBox())!.y);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
});

test("the subtitle is 896px wide at most, two lines on a desktop", async ({ page }) => {
  // 56rem since 2026-11-14 (the design), where it was 600px.
  const lede = (await page.getByRole("heading", { level: 1 }).locator("+ p").boundingBox())!;
  expect(lede.width).toBeLessThanOrEqual(896);
});

const proofs = (page: Page) => hero(page).locator("ul:not([aria-label]):not([data-copy]) > li");

test("the title, subtitle, email field and proofs are centred on one axis", async ({ page }) => {
  // Centred since 2026-11-14 (Figma 4886:1856), where all of it read from
  // the start edge.
  const centres = [];
  for (const locator of [
    page.getByRole("heading", { level: 1 }),
    page.getByRole("heading", { level: 1 }).locator("+ p"),
    hero(page).locator("form > div").first(),
    proofs(page).first().locator("xpath=.."),
  ]) {
    const box = (await locator.boundingBox())!;
    centres.push(box.x + box.width / 2);
  }
  const middle = page.viewportSize()!.width / 2;
  for (const centre of centres) expect(Math.abs(centre - middle)).toBeLessThan(2);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("text-align", "center");
});

test("only the rating carries a mark, and every other line is its words alone", async ({
  page,
}) => {
  await expect(proofs(page)).toHaveCount(4);
  await expect(proofs(page).first().locator("> span")).toHaveCount(1);
  await expect(hero(page).locator("ul:not([aria-label]):not([data-copy]) li > span")).toHaveCount(
    1,
  );
  await expect(proofs(page)).toHaveText([
    "4.8 on Google reviews",
    "182+ Dubai projects",
    "SIRA Licence",
    "by Maple Technologies",
  ]);
});

test("from md the four share one line, with a drawn rule between each", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 768, "a phone wraps them, with no rules");
  const boxes = await proofs(page).evaluateAll((all) =>
    all.map((li) => {
      const r = li.getBoundingClientRect();
      return { y: r.y, rule: getComputedStyle(li, "::before").width };
    }),
  );
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
  expect(boxes.map((box) => box.rule)).toEqual(["auto", "1px", "1px", "1px"]);
});

test("the proofs sit under the email field at every width, inside the screen", async ({ page }) => {
  const width = page.viewportSize()?.width ?? 0;
  const list = (await proofs(page).first().locator("xpath=..").boundingBox())!;
  const field = (await hero(page).locator("form > div").first().boundingBox())!;
  expect(list.y).toBeGreaterThanOrEqual(field.y + field.height);
  expect(list.x).toBeGreaterThanOrEqual(0);
  expect(list.x + list.width).toBeLessThanOrEqual(width);
});

test("the email field is 44px tall, and 376px wide where there is room", async ({ page }) => {
  const field = (await hero(page).locator("form > div").first().boundingBox())!;
  expect(Math.round(field.height)).toBe(44);
  const width = page.viewportSize()!.width;
  expect(Math.round(field.width)).toBe(Math.min(376, Math.round(width - 48)));
});

test.describe("the email field", () => {
  test.beforeEach(async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
  });

  test("sends an address as a lead, and thanks the visitor", async ({ page }) => {
    const address = `hero-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}@example.com`;
    await hero(page).getByRole("textbox", { name: "Email" }).fill(address);
    await hero(page).getByRole("button", { name: "Book a site visit" }).click();
    await expect(hero(page).getByRole("status")).toContainText(
      "We will reply by email within 6 hours to arrange your site visit.",
    );
    const mail = await sentMail(address);
    expect(mail.replyTo).toBe(address);
    expect(line(mail, "Email")).toBe(address);
    expect(line(mail, "Name")).toBe("not given");
  });

  test("says what is wrong with an address that is not one, and sends nothing", async ({
    page,
  }) => {
    const marker = `nothere${Date.now().toString(36)}`;
    await hero(page).getByRole("textbox", { name: "Email" }).fill(marker);
    await hero(page).getByRole("button", { name: "Book a site visit" }).click();
    await expect(hero(page).getByRole("alert")).toHaveText("Check the email address.");
    await expect(hero(page).getByRole("textbox", { name: "Email" })).toBeFocused();
    expect(await mailFor(marker)).toEqual([]);
  });

  // The light band swipes as the nav's light button beside it does
  // (Shivanshu, 2026-11-15): empty to a brown-100 outline, the ground back in
  // from the start edge in 300ms, ending brown-900 on brown-100 as it began.
  test("its button swipes on hover, ending as it began", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "hover is a mouse concern");
    const button = hero(page).getByRole("button", { name: "Book a site visit" });
    const BROWN_100 = "rgb(240, 233, 221)";
    const BROWN_900 = "rgb(20, 17, 14)";
    const look = () =>
      button.evaluate((el) => {
        const s = getComputedStyle(el);
        return { ground: s.backgroundColor, ink: s.color };
      });
    expect(await look()).toEqual({ ground: BROWN_100, ink: BROWN_900 });

    await button.hover();
    const swipe = await button.evaluate((el) => {
      const animation = el
        .getAnimations()
        .find((a) => (a as CSSAnimation).animationName.endsWith("button-swipe"))!;
      animation.pause();
      const duration = animation.effect!.getComputedTiming().duration;
      animation.currentTime = 0;
      const s = getComputedStyle(el);
      const start = {
        size: s.backgroundSize,
        ground: s.backgroundColor,
        border: s.borderTopColor,
        ink: s.color,
        image: s.backgroundImage,
      };
      animation.finish();
      return { duration, start };
    });
    expect(swipe.duration).toBe(300);
    expect(swipe.start).toEqual({
      size: "0% 100%",
      ground: "rgba(0, 0, 0, 0)",
      border: BROWN_100,
      ink: BROWN_100,
      image: `linear-gradient(${BROWN_100}, ${BROWN_100})`,
    });
    await expect.poll(() => button.evaluate((el) => getComputedStyle(el).color)).toBe(BROWN_900);
    await expectAccessible(page);
  });
});

test.describe("the makers' marks", () => {
  // Drifting again with four makers (Shivanshu, 2026-12-14); they stood still,
  // centred, with three from 2026-12-12.
  const rail = (page: Page) => hero(page).locator("[data-hero-brands]");
  const railTrack = (page: Page) => rail(page).locator("> div");
  const railTime = (page: Page) =>
    railTrack(page).evaluate(async (el) => {
      // The build prefixes the module's name onto the keyframes'.
      const drift = el
        .getAnimations()
        .find((a) => (a as CSSAnimation).animationName.endsWith("hero-marks"));
      if (!drift) return null;
      // Once a pending pause has settled: on CI's slow runner Linux WebKit
      // gave the running time while the pause was pending, then settled it
      // 70ms earlier (PR #94, 2026-12-18). A running drift is ready at once.
      await drift.ready;
      return Number(drift.currentTime);
    });

  test("drift by one run in a loop, each maker heard once", async ({ page }) => {
    await expect(railTrack(page)).toHaveCSS("animation-name", /hero-marks$/);
    await expect(rail(page).locator("[data-copy]")).toHaveCount(DRIFT_RUNS - 1);
    for (const brand of BRANDS) {
      await expect(rail(page).getByRole("img", { name: brand.name, exact: true })).toHaveCount(1);
    }
    const before = (await railTime(page))!;
    await expect.poll(() => railTime(page)).toBeGreaterThan(before);
  });

  // WCAG 2.2.2: it moves for longer than five seconds, so the strip's pause
  // button stops it too.
  test("stop on the pause button", async ({ page }) => {
    await pressPause(page);
    await expect(pause(page)).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => railTrack(page).evaluate((el) => getComputedStyle(el).animationPlayState))
      .toBe("paused");
    const held = await railTime(page);
    await page.waitForTimeout(300);
    expect(await railTime(page)).toBe(held);
  });

  test.describe("under reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("stand still, the copies gone, one mark for each maker", async ({ page }) => {
      await expect(railTrack(page)).toHaveCSS("animation-name", "none");
      for (const copy of await rail(page).locator("[data-copy]").all()) {
        await expect(copy).toBeHidden();
      }
      await expect(rail(page).getByRole("img")).toHaveCount(BRANDS.length);
    });
  });
});

test("the rating line has no outline", async ({ page }) => {
  const line = page.getByText(/4\.8 on Google reviews/).locator("xpath=..");
  await expect(line).toHaveCSS("border-top-style", "none");
});

test("the strip is a share of the screen: about 42% of its height, or less", async ({ page }) => {
  const box = (await strip(page).boundingBox())!;
  const height = page.viewportSize()!.height;
  expect(box.height).toBeLessThanOrEqual(height * 0.42 + 1);
  expect(box.height).toBeGreaterThan(120);
});

test("the strip's top edge sits at 95% of the screen, so the page asks to be scrolled", async ({
  page,
}) => {
  // 2026-11-14: only its top shows above the fold, where it used to end at
  // the screen's foot. Below lg the nav floats over the foot, so the 5% is
  // above it; a phone whose copy needs more room pushes it further down.
  await page.evaluate(() => scrollTo(0, 0));
  const top = (await strip(page).boundingBox())!.y;
  const height = page.viewportSize()!.height;
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    expect(Math.abs(top - height * 0.95)).toBeLessThanOrEqual(1);
  } else {
    // At most 5% of the screen shows above the floating nav, give or take
    // the few pixels between the nav's box and the room the hero keeps for it.
    const nav = (await page.locator("header").boundingBox())!;
    expect(nav.y - top).toBeLessThanOrEqual(height * 0.05 + 12);
  }
});

/**
 * A card's width: 4:3 at the strip's height, or 80% of the strip where that
 * is less, as on a phone (Shivanshu, 2026-12-13).
 */
const cardWidth = (stripBox: { width: number; height: number }) =>
  Math.min((stripBox.height * 4) / 3, stripBox.width * 0.8);

test("the cards are as tall as the strip, at 4:3, and never wider than 80% of it", async ({
  page,
}) => {
  const stripBox = (await strip(page).boundingBox())!;
  const card = (await cards(page).first().boundingBox())!;
  expect(Math.abs(card.height - stripBox.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(card.width - cardWidth(stripBox))).toBeLessThan(1);
});

test("on a phone a card is 80% of the screen, and the next one shows beside it", async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 768, "from a tablet up 4:3 fits");
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  const [first, second] = await cards(page).evaluateAll((all) =>
    all.slice(0, 2).map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
  );
  expect(Math.abs(first!.width - width * 0.8)).toBeLessThan(1);
  // One gap between them, and 80% and a gap leave the rest of the screen to
  // the next card.
  expect(second!.left - first!.right).toBeLessThan(10);
  expect(first!.width + 10).toBeLessThan(width);
});

test.describe("the hand on the strip", () => {
  const firstX = (page: Page) =>
    cards(page)
      .first()
      .evaluate((el) => el.getBoundingClientRect().x);

  test.beforeEach(async ({ page }) => {
    // The banner would sit over the strip on a 1280x720 screen.
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    // Paused, so only the hand moves it.
    await pressPause(page);
    await showStrip(page);
  });

  test("a mouse dragged left carries the strip left with it", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse drag");
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height * 0.2;
    const before = await firstX(page);
    await page.mouse.move(box.x + 600, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 500, y, { steps: 5 });
    await page.mouse.move(box.x + 400, y, { steps: 5 });
    // The hand rests before it lets go, so nothing carries on past it.
    await page.waitForTimeout(200);
    await page.mouse.up();
    const moved = before - (await firstX(page));
    // 200px of hand, give or take the wrap of one pass.
    expect(Math.abs(moved - 200)).toBeLessThan(2);
    await expect(strip(page)).not.toHaveAttribute("data-gliding");
  });

  test("a flick carries the strip on past the hand, eases off and stops (2026-12-16)", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "a mouse drag");
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height * 0.2;
    const before = await firstX(page);
    // 100px, 10px every 16ms, let go 16ms after the last move, each event's
    // time set through CDP. Playwright's mouse waits for the page to take each
    // move, so on a busy runner the release came more than FLING_WINDOW_MS
    // after the last one and read, rightly, as a hand that rested (PR #92's
    // CI, 2026-12-18). The strip reads the hand's speed from event.timeStamp.
    const cdp = await page.context().newCDPSession(page);
    const start = Date.now() / 1000;
    const hand = (
      type: "mouseMoved" | "mousePressed" | "mouseReleased",
      x: number,
      ms: number,
      buttons: number,
    ) =>
      cdp.send("Input.dispatchMouseEvent", {
        type,
        x: box.x + x,
        y,
        button: "left",
        buttons,
        clickCount: 1,
        timestamp: start + ms / 1000,
      });
    await hand("mouseMoved", 600, 0, 0);
    await hand("mousePressed", 600, 16, 1);
    for (let step = 1; step <= 10; step += 1) {
      await hand("mouseMoved", 600 - step * 10, 16 + step * 16, 1);
    }
    await hand("mouseReleased", 500, 16 + 11 * 16, 0);
    await expect(strip(page)).toHaveAttribute("data-gliding", "");
    await expect(strip(page)).not.toHaveAttribute("data-gliding");
    const moved = before - (await firstX(page));
    expect(moved).toBeGreaterThan(110);
    // At rest where the glide ended: the strip is paused.
    const [a, b] = await drift(page);
    expect(a).toBe(b);
  });

  test("a drag that ends on a card's link does not open it", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse drag");
    const link = (await cards(page).first().getByRole("link").boundingBox())!;
    await cards(page).first().getByRole("link").focus();
    await page.mouse.move(link.x + link.width / 2 + 120, link.y + link.height / 2);
    await page.mouse.down();
    await page.mouse.move(link.x + link.width / 2, link.y + link.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/$/);
  });

  test("a trackpad swiped sideways moves it; up and down still scrolls the page", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "a trackpad");
    const box = (await strip(page).boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + box.height * 0.2);
    const before = await firstX(page);
    await page.mouse.wheel(120, 0);
    await expect.poll(async () => before - (await firstX(page))).toBeGreaterThan(100);
    const scrolled = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled);
  });

  // Found 2026-10-28: the browser recomputes :hover only when the pointer
  // moves, so a swipe under a still pointer left the overlay (now the label)
  // speaking for the card it began on.
  test("a swipe under a still pointer gives the label the card now under it", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "a trackpad");
    const first = (await cards(page).nth(1).boundingBox())!;
    const x = first.x + first.width / 2;
    const y = first.y + first.height / 2;
    const frames = await watchLabel(page);
    await page.mouse.move(x, y);
    await expect(label(page)).toHaveCSS("opacity", "1");
    expect(await said(page)).toBe("View curtains");
    await frames();
    // One card and a bit: the next card ends up under the pointer.
    for (let i = 0; i < 10; i++) await page.mouse.wheel(first.width / 8, 0);
    const card = await under(page, x, y);
    expect(card.words).not.toBe("View curtains");
    await expect.poll(() => said(page)).toBe(card.words);
    const seen = await frames();
    expectNeverLetGo(seen);
    expectStill(seen, "View ");
  });

  test("a mouse drag leaves the label on the card the hand ends on", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse drag");
    const start = (await cards(page).nth(1).boundingBox())!;
    const y = start.y + start.height / 2;
    await page.mouse.move(start.x + start.width - 20, y);
    await page.mouse.down();
    await page.mouse.move(start.x + 20, y, { steps: 10 });
    await page.mouse.up();
    // Once the strip has carried on and stopped.
    await expect(strip(page)).not.toHaveAttribute("data-gliding");
    const { words } = await under(page, start.x + 20, y);
    await expect.poll(() => said(page)).toBe(words);
    await expect(label(page)).toHaveCSS("opacity", "1");
  });

  test("a mouse that drags off the strip keeps the label, which shuts when it lets go", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "a mouse drag");
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height * 0.2;
    await page.mouse.move(box.x + 500, y);
    await expect(label(page)).toHaveCSS("opacity", "1");
    const frames = await watchLabel(page);
    await page.mouse.down();
    await page.mouse.move(box.x + 520, y, { steps: 4 });
    await page.mouse.move(box.x + 520, box.y - 60, { steps: 12 });
    expectNeverLetGo(await frames());
    await page.mouse.up();
    await expect(label(page)).not.toHaveAttribute("data-on");
    await expect(strip(page)).not.toHaveCSS("cursor", "none");
  });

  test("leaves a paused strip paused", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse drag");
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height * 0.2;
    await page.mouse.move(box.x + 600, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 450, y, { steps: 5 });
    await page.mouse.up();
    await page.mouse.move(0, 0);
    // Paused after the glide the flick sets off, too.
    await expect(strip(page)).not.toHaveAttribute("data-gliding");
    const [a, b] = await drift(page);
    expect(a).toBe(b);
  });
});

// The hardware carousel's glass until 2026-12-21, and this is what stays of it.
test("the pause button is light glass with the lightest shadow, at 32px", async ({ page }) => {
  const [drawn, wanted] = await pause(page).evaluate((button) => {
    const read = (el: Element) => {
      const { backgroundColor, boxShadow, borderTopStyle } = getComputedStyle(el);
      return { backgroundColor, boxShadow, borderTopStyle };
    };
    const probe = document.body.appendChild(document.createElement("div"));
    probe.style.cssText =
      "background-color: var(--glass-bg); box-shadow: var(--shadow-sm); border: 1px solid";
    const tokens = read(probe);
    probe.remove();
    return [read(button), tokens];
  });
  expect(drawn).toEqual(wanted);
  const box = (await pause(page).boundingBox())!;
  expect(Math.round(box.width)).toBe(32);
  expect(Math.round(box.height)).toBe(32);
});

test("there are no arrows on the strip any more", async ({ page }) => {
  await expect(page.getByRole("button", { name: /Previous image|Next image/ })).toHaveCount(0);
});

test.describe("with a mouse", () => {
  test.beforeEach(({ hasTouch }) => {
    test.skip(hasTouch, "hover is a pointer behaviour");
  });

  // The second copy took no pointer while it was inert, which lost the hover
  // on every card once the loop brought it round, Lighting first, and after any
  // swipe that landed on it (reported three ways, found 2026-11-04).
  test.describe("in the loop's second round", () => {
    // The consent banner sits over the strip's left end, where these hover.
    test.beforeEach(async ({ page }) => {
      await withConsentDecided(page);
      await page.reload();
      await expectHydrated(page);
      // Wholly on screen, as for a visitor about to hover it.
      await strip(page).scrollIntoViewIfNeeded();
    });

    const seek = (page: Page, fraction: number) =>
      track(page).evaluate((el, f) => {
        const [animation] = el.getAnimations();
        animation!.currentTime = Number(animation!.effect!.getComputedTiming().duration) * f;
      }, fraction);

    /** Rests the pointer on `x` and reads the card it reached, once the label says it. */
    const hoverAt = async (page: Page, x: number) => {
      const box = (await strip(page).boundingBox())!;
      await page.mouse.move(1, 1);
      await page.mouse.move(x - 3, box.y + 20);
      await page.mouse.move(x, box.y + 20, { steps: 3 });
      await expect(label(page)).toHaveCSS("opacity", "1");
      const card = await under(page, x, box.y + 20);
      await expect.poll(() => said(page)).toBe(card.words);
      return card;
    };
    /** Where to rest on each card of the second copy now on screen, in order. */
    const copyOnScreen = (page: Page) =>
      strip(page)
        .locator("ul[data-copy]:not([data-lead]) > li")
        .evaluateAll((all) =>
          all
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.right > 40 && r.left < window.innerWidth - 40)
            .map((r) => {
              const start = Math.max(r.left, 0);
              const end = Math.min(r.right, window.innerWidth);
              return (start + end) / 2;
            }),
        );
    // A little short of the wrap: at the wrap itself the first copy takes over,
    // the same picture.
    const NEAR_THE_END = 0.9;

    test("the label says Lighting when it comes round again", async ({ page }) => {
      await seek(page, NEAR_THE_END);
      const [x] = await copyOnScreen(page);
      expect(await hoverAt(page, x!)).toEqual({ index: 0, words: "View lighting", copy: true });
    });

    test("it says every card of the second copy on screen", async ({ page }) => {
      await seek(page, NEAR_THE_END);
      const count = (await copyOnScreen(page)).length;
      expect(count).toBeGreaterThan(1);
      for (let index = 0; index < count; index += 1) {
        await page.mouse.move(1, 1);
        await seek(page, NEAR_THE_END);
        const card = await hoverAt(page, (await copyOnScreen(page))[index]!);
        const words = await tagOf(page, index).textContent();
        expect(card).toEqual({ index, words, copy: true });
      }
    });

    test("a hover slows the drift there to a crawl, as it does on the first copy", async ({
      page,
    }) => {
      await seek(page, NEAR_THE_END);
      await hoverAt(page, (await copyOnScreen(page))[1]!);
      await expect.poll(() => rate(page)).toBe(CRAWL);
    });

    test("after a drag that lands on it, the next hover still works", async ({ page }) => {
      // Dragged right, back through the pass, so it stays in the second copy.
      await seek(page, NEAR_THE_END);
      const box = (await strip(page).boundingBox())!;
      const y = box.y + 20;
      const width = page.viewportSize()!.width;
      await page.mouse.move(width * 0.3, y);
      await page.mouse.down();
      await page.mouse.move(width * 0.5, y, { steps: 10 });
      await page.mouse.up();
      const [x] = await copyOnScreen(page);
      expect((await hoverAt(page, x!)).copy).toBe(true);
    });

    test("after a sideways trackpad swipe, the card under the pointer shows", async ({ page }) => {
      await seek(page, 0.7);
      const width = page.viewportSize()!.width;
      await hoverAt(page, width * 0.5);
      await page.mouse.wheel(600, 0);
      const y = (await strip(page).boundingBox())!.y + 20;
      await expect
        .poll(async () => (await under(page, width * 0.5, y)).words === (await said(page)))
        .toBe(true);
      await expect(label(page)).toHaveCSS("opacity", "1");
    });

    test("its link opens, and Tab still never lands on it", async ({ page }) => {
      await seek(page, NEAR_THE_END);
      const [x] = await copyOnScreen(page);
      const { index } = await hoverAt(page, x!);
      const link = strip(page)
        .locator("ul[data-copy]:not([data-lead]) > li")
        .nth(index)
        .getByRole("link", { includeHidden: true });
      await expect(link).toHaveAttribute("tabindex", "-1");
      await expect(link).toBeInViewport();
      await link.click({ force: true });
      await expect(page).toHaveURL(/\/solutions\/[a-z-]+$/);
    });
  });

  test("shows no label until the strip is hovered, and no card's own tag even then", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    await expect(label(page)).toHaveCSS("opacity", "0");
    await hoverCard(page, 2);
    await expect(label(page)).toHaveCSS("opacity", "1");
    // The label says it: the card's own tag would say it twice.
    for (const index of [0, 1, 2]) await expect(tagOf(page, index)).toHaveCSS("opacity", "0");
  });

  // Shivanshu, 2026-12-13: a crawl, not the stop it was.
  test("hovering a card slows the strip to a crawl, still moving, and says it", async ({
    page,
  }) => {
    await hoverCard(page, 2);
    await expect(label(page)).toHaveCSS("opacity", "1");
    await expect.poll(() => rate(page)).toBe(CRAWL);
    const clock = () => track(page).evaluate((el) => Number(el.getAnimations()[0]!.currentTime));
    const before = await clock();
    await page.waitForTimeout(1000);
    const ran = (await clock()) - before;
    // A second of the page is 80ms of the drift's clock: moving, slowly.
    expect(ran).toBeGreaterThan(20);
    expect(ran).toBeLessThan(400);
  });

  test("the photograph has no shade, blur or words over it", async ({ page }) => {
    await hoverCard(page, 0);
    const card = cards(page).first();
    expect(await card.evaluate((el) => getComputedStyle(el, "::before").content)).toBe("none");
    await expect(card.locator("p")).toHaveCount(0);
  });

  test("leaving the card brings the strip back to its own pace", async ({ page }) => {
    await hoverCard(page, 2);
    await expect.poll(() => rate(page)).toBe(CRAWL);
    await page.mouse.move(0, 0);
    await expect.poll(() => rate(page)).toBe(1);
    await expect(label(page)).toHaveCSS("opacity", "0");
    const [a, b] = await drift(page);
    expect(a).not.toBe(b);
  });
});

// Shivanshu, 2026-12-21: one label for the whole strip, which follows the
// pointer everywhere over it and never shuts or opens again inside, where a tag
// to each card stopped short of its edge, closed there and opened on the next.
// "View" stays exactly where it is: only the name after it flips.
test.describe("the one label, with a mouse", () => {
  for (const { path, word } of [
    { path: "/", word: "View " },
    { path: "/ar", word: "عرض " },
  ]) {
    test.describe(`on ${path}`, () => {
      let frames: () => Promise<Frame[]>;

      test.beforeEach(async ({ hasTouch, page }) => {
        test.skip(hasTouch, "a mouse's; a finger has each card's own tag");
        // The banner covers the first cards on a 1280x720 screen.
        await withConsentDecided(page);
        await page.goto(path);
        await expectHydrated(page);
        await showStrip(page);
        frames = await watchLabel(page);
      });

      /**
       * The first card with its end edge well inside the screen, and a line
       * across its middle. Read with the mouse already on it and the strip at its
       * crawl: at the drift's full pace, a slow machine can have the next card under
       * the mouse by the time it gets there.
       */
      const crossing = async (page: Page) => {
        const read = () =>
          cards(page).evaluateAll((els) =>
            els.map((el, index) => {
              const { right, top, bottom } = el.getBoundingClientRect();
              return { index, right, top, bottom, y: (top + bottom) / 2 };
            }),
          );
        const { index, right, y } = (await read()).find((it) => it.right > 300 && it.right < 1000)!;
        await page.mouse.move(right - 150, y);
        await expect.poll(() => rate(page)).toBe(CRAWL);
        return (await read())[index]!;
      };
      /** A card's own words, the label's from now on. */
      const wordsOf = (page: Page, index: number) => tagOf(page, index).textContent();

      test("stays open over an edge and a gap, its first word still, there and back twice", async ({
        page,
      }) => {
        const card = await crossing(page);
        await page.mouse.move(card.right - 60, card.y);
        await expect(label(page)).toHaveCSS("opacity", "1");
        await frames();
        for (let pass = 0; pass < 2; pass += 1) {
          for (let by = -60; by <= 60; by += 4) await page.mouse.move(card.right + by, card.y);
          for (let by = 60; by >= -60; by -= 4) await page.mouse.move(card.right + by, card.y);
        }
        const seen = await frames();
        expectNeverLetGo(seen);
        expectStill(seen, word);
        const [a, b] = [await wordsOf(page, card.index), await wordsOf(page, card.index + 1)];
        expect(heard(seen)).toEqual([a, b, a, b, a]);
      });

      test("flips the name as the strip drifts a card under a still pointer", async ({ page }) => {
        const card = await crossing(page);
        const next = (await wordsOf(page, card.index + 1))!;
        // The strip runs on some 10px as its pace eases to the crawl.
        await page.mouse.move(card.right - 24, card.y);
        await expect(label(page)).toHaveCSS("opacity", "1");
        await frames();
        // The rest of the card and the gap, at some 4px a second.
        await expect.poll(() => said(page), { timeout: 20_000 }).toBe(next);
        await page.waitForTimeout(400);
        const seen = await frames();
        expectNeverLetGo(seen);
        expectStill(seen, word);
        expect(heard(seen)).toEqual([await wordsOf(page, card.index), next]);
      });

      test("goes to the picture's very top and foot, past which it runs with the pointer", async ({
        page,
      }) => {
        const card = await crossing(page);
        const x = card.right - 120;
        for (const y of [card.top + 1, card.bottom - 1]) {
          await page.mouse.move(x, card.y);
          await page.mouse.move(x, y, { steps: 4 });
          await expect(label(page)).toHaveCSS("opacity", "1");
          // The strip can end at the screen's foot, which holds the label whole.
          const half = (await label(page).boundingBox())!.height / 2;
          const held = Math.min(y, page.viewportSize()!.height - half);
          expect(Math.abs((await middle(label(page))).y - held)).toBeLessThan(1);
        }
      });

      test("is whole on the screen at the screen's own edges, the pointer still in it", async ({
        page,
      }) => {
        const { y } = await crossing(page);
        const width = await page.evaluate(() => document.documentElement.clientWidth);
        for (const x of [1, width - 2]) {
          await page.mouse.move(x, y, { steps: 2 });
          await expect(label(page)).toHaveCSS("opacity", "1");
          await page.waitForTimeout(600);
          for (const frame of await frames()) if (frame.open) expect(frame.inside).toBe(true);
          const box = (await label(page).boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(-0.5);
          expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
        }
      });

      test("flips the name upwards and eases to its width, at the label's end alone", async ({
        page,
      }) => {
        const card = await crossing(page);
        await page.mouse.move(card.right - 40, card.y);
        await expect(label(page)).toHaveCSS("opacity", "1");
        await page.waitForTimeout(500);
        // The last frame before the move. The first one after the frames so far
        // are taken can come after it on a slow machine, with the new name.
        const from = (await frames()).at(-1)!;
        await page.mouse.move(card.right + 40, card.y);
        await page.waitForTimeout(900);
        const seen = [from, ...(await frames())];
        const to = seen.at(-1)!;
        expect(to.words).not.toBe(from.words);
        const measure = (index: number) =>
          tagOf(page, index).evaluate((el) => el.getBoundingClientRect().width);
        expect(from.width).toBeCloseTo(await measure(card.index), 0);
        expect(to.width).toBeCloseTo(await measure(card.index + 1), 0);
        // Through widths between, never past either end, the first word still.
        const widths = seen.map((frame) => frame.width);
        const [low, high] = [Math.min(from.width, to.width), Math.max(from.width, to.width)];
        expect(new Set(widths.map((it) => it.toFixed(1))).size).toBeGreaterThan(3);
        expect(widths.every((it) => it >= low - 0.1 && it <= high + 0.1)).toBe(true);
        expectStill(seen, word);
        // The old name seen going up as the new one comes in from below.
        const mid = seen.find(
          (frame) =>
            frame.words === to.words && frame.slots.every((it) => it.opacity > 0 && it.opacity < 1),
        )!;
        const [came, went] = [mid.slots.find((it) => it.now)!, mid.slots.find((it) => !it.now)!];
        expect([word + came.words, word + went.words]).toEqual([to.words, from.words]);
        const rest = to.slots.find((it) => it.now)!.rise;
        expect(came.rise).toBeGreaterThan(rest);
        expect(went.rise).toBeLessThan(rest);
        // And it is gone at the end.
        expect(to.slots.find((it) => !it.now)!.opacity).toBe(0);
      });

      test("sets its words as the card's own tag does, at the page's start side", async ({
        page,
      }) => {
        const card = await crossing(page);
        await page.mouse.move(card.right - 80, card.y);
        await expect(label(page)).toHaveCSS("opacity", "1");
        const edges = await label(page).evaluate((el) => {
          const box = el.getBoundingClientRect();
          const [first, name] = [el.firstElementChild!, el.querySelector("[data-now]")!].map((it) =>
            it.getBoundingClientRect(),
          );
          const rtl = getComputedStyle(el).direction === "rtl";
          return {
            rtl,
            start: rtl ? box.right - first!.right : first!.left - box.left,
            end: rtl ? name!.left - box.left : box.right - name!.right,
            join: rtl ? first!.left - name!.right : name!.left - first!.right,
          };
        });
        expect(edges.rtl).toBe(path === "/ar");
        // The tag's 12px and its 1px border at both ends, and nothing between
        // the first word's space and the name.
        expect(edges.start).toBeCloseTo(13, 0);
        expect(Math.abs(edges.end - 13)).toBeLessThan(1.5);
        expect(edges.join).toBeCloseTo(0, 0);
      });

      test("fades where the pointer left it, and gives the pointer back", async ({ page }) => {
        const card = await crossing(page);
        await page.mouse.move(card.right - 80, card.top + 20);
        await expect(label(page)).toHaveCSS("opacity", "1");
        const left = await middle(label(page));
        await frames();
        await page.mouse.move(card.right - 80, card.top - 40);
        await expect(label(page)).toHaveCSS("opacity", "0");
        const fading = (await frames()).filter((frame) => !frame.open && frame.opacity > 0);
        expect(fading.length).toBeGreaterThan(0);
        for (const frame of fading) expect(frame.cursor).not.toBe("none");
        const now = await middle(label(page));
        expect(Math.hypot(now.x - left.x, now.y - left.y)).toBeLessThan(1);
      });
    });
  }
});

test("keyboard focus shows a card's own tag, and never the label", async ({ page }) => {
  await expectHydrated(page);
  await page.keyboard.press("Shift");
  await cards(page).first().getByRole("link").focus();
  await expect(tagOf(page, 0)).toHaveCSS("opacity", "1");
  await expect(label(page)).not.toHaveAttribute("data-on");
  await expect(label(page)).toHaveCSS("opacity", "0");
});

test.describe("on a touch screen", () => {
  test.beforeEach(({ hasTouch }) => {
    test.skip(!hasTouch, "no hover to stand in for");
  });

  test("every tag shows without a hover, still, at its card's foot", async ({ page }) => {
    for (const index of [0, 3, 7]) {
      await expect(tagOf(page, index)).toHaveCSS("opacity", "1");
    }
    // Both in one frame: the strip drifts between two separate reads.
    const { card, tag } = await cards(page)
      .first()
      .evaluate((el) => ({
        card: el.getBoundingClientRect().toJSON() as DOMRect,
        tag: el.querySelector("[data-tag]")!.getBoundingClientRect().toJSON() as DOMRect,
      }));
    expect(Math.abs(tag.x - (card.x + 16))).toBeLessThan(0.5);
    expect(Math.abs(tag.bottom - (card.bottom - 16))).toBeLessThan(0.5);
  });

  test("a finger moving over the strip opens no label", async ({ page }) => {
    await expectHydrated(page);
    await showStrip(page);
    const box = (await strip(page).boundingBox())!;
    await strip(page).dispatchEvent("pointermove", {
      pointerType: "touch",
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    });
    await expect(label(page)).not.toHaveAttribute("data-on");
    await expect(label(page)).toHaveCSS("opacity", "0");
  });
});

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the strip never moves", async ({ page }) => {
    const [a, b] = await drift(page);
    expect(a).toBe(b);
    expect(await track(page).evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });

  test("a mouse drag scrolls the strip instead", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse drag");
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    await showStrip(page);
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height * 0.2;
    await page.mouse.move(box.x + 600, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, y, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });

  test("drops the loop's second copy and the pause button", async ({ page }) => {
    // The second copy and the lead cards both.
    for (const list of await strip(page).locator("ul[data-copy]").all()) {
      await expect(list).toBeHidden();
    }
    await expect(pause(page)).toBeHidden();
  });

  test("scrolls sideways by hand instead", async ({ page }) => {
    await expect(strip(page)).toHaveCSS("overflow-x", "auto");
    // A whole strip's width along, so the snap cannot pull it back to 0.
    await strip(page).evaluate((el) => {
      el.scrollLeft = el.clientWidth;
    });
    await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });

  // Here, not above: the moving strip never holds still for scrollIntoView.
  test("every card's image loads", async ({ page }) => {
    const images = cards(page).locator("img");
    await expect(images).toHaveCount(8);
    for (const img of await images.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
  });

  // Lazy cards stayed blank once the GPU carried them on screen: the strip
  // seemed to run once and stop (2026-10-28). Every card, both copies, is
  // loaded without being brought near the screen.
  test("every image in both copies loads where it is, without being brought on screen", async ({
    page,
  }) => {
    const images = strip(page).locator("img");
    // Both copies of the eight, and the two lead cards.
    await expect(images).toHaveCount(18);
    await expect
      .poll(() =>
        images.evaluateAll(
          (all) => all.filter((img) => !(img as HTMLImageElement).naturalWidth).length,
        ),
      )
      .toBe(0);
  });

  test("still passes axe", async ({ page }) => {
    await expectAccessible(page, { include: "section[data-hero]" });
  });
});

test.describe("keyboard", () => {
  test("Tab runs from the email field's button to the pause button, then each card's link", async ({
    page,
  }) => {
    // A Tab walk through links: WebKit, like Safari on a Mac, skips links on
    // Tab unless the reader turns that on (keyboard.spec.ts). Nothing in the
    // makers' marks takes focus, and the honeypot is out of the tab order.
    test.skip(test.info().project.name === "iPhone 17", "Tab reaches links only in Chromium");
    await hero(page).getByRole("button", { name: "Book a site visit" }).focus();
    const expected = [
      "Pause the images",
      "View lighting",
      "View curtains",
      "View cameras",
      "View controllers",
      "View smart locks",
      "View garage doors",
      "View air conditioning",
      "View audio",
    ];
    for (const name of expected) {
      await page.keyboard.press("Tab");
      const now = await page.evaluate(
        () =>
          document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent,
      );
      expect(now?.trim()).toBe(name);
    }
  });

  test("every card Tab reaches is brought fully on screen, and the strip never scrolls", async ({
    page,
  }) => {
    // Found 2026-10-28: the browser half-revealed off-screen cards by
    // scrolling the clipped strip and left the offset behind.
    //
    // The whole card is the focused link (2026-12-13), so every card has to
    // fit the screen: on a phone it is 80% of it, where 4:3 came to more
    // (437px on Galaxy S24's 360, which failed this on CI).
    test.skip(
      test.info().project.name === "iPhone 17",
      "WebKit emulation does not scroll Tab focus into view (focus-visible.spec.ts)",
    );
    await expectHydrated(page);
    await page.getByRole("button", { name: "Pause the images" }).focus();
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      // The reveal runs just after the focus lands.
      await expect
        .poll(
          () =>
            page.evaluate((w) => {
              const b = document.activeElement!.getBoundingClientRect();
              return b.left >= 0 && b.right <= w ? "on screen" : `${b.left}..${b.right}`;
            }, width),
          { message: `card ${i}` },
        )
        .toBe("on screen");
    }
    await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBe(0);
  });

  test("brings the first card back on screen after the strip has run past a pass", async ({
    page,
  }) => {
    // Found 2026-11-21 on CI (focus-visible.spec.ts): the reveal clamped to
    // the first pass, so once currentTime had run past it, as a minute on the
    // page leaves it, the strip went to that pass's end and
    // the focused card a whole copy's width off screen. A focus, not a Tab,
    // so every engine runs it: the reveal is in the focus event.
    await expectHydrated(page);
    const first = cards(page).first();
    await strip(page).evaluate((el) => {
      const [drift] = el.firstElementChild!.getAnimations();
      const duration = Number(drift!.effect!.getComputedTiming().duration);
      drift!.currentTime = 4 * duration + duration / 3;
    });
    expect(await first.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThan(0);
    await first.getByRole("link").focus();
    await expect
      .poll(() =>
        first.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return b.left >= 0 && b.left < innerWidth ? "on screen" : `${b.left}..${b.right}`;
        }),
      )
      .toBe("on screen");
  });

  test("a focused card's link draws a visible ring", async ({ page }) => {
    const link = cards(page).first().getByRole("link");
    // Keyboard focus without a Tab walk, which WebKit would take past links:
    // a key press, then focus, is :focus-visible in every engine.
    await page.keyboard.press("Shift");
    await link.focus();
    expect(await link.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    const outline = await link.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  });

  test("Space on the pause button toggles it", async ({ page }) => {
    await pause(page).focus();
    await page.keyboard.press("Space");
    await expect(pause(page)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(pause(page)).toHaveAttribute("aria-pressed", "false");
  });
});

test("the hero does not shift as its images arrive", async ({ page }) => {
  await page.goto("/", { waitUntil: "commit" });
  const shift = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[]) {
            if (!entry.hadRecentInput) total += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        addEventListener("load", () => setTimeout(() => resolve(total), 500));
        if (document.readyState === "complete") setTimeout(() => resolve(total), 500);
      }),
  );
  // CLAUDE.md's project target is CLS under 0.05 for the page.
  expect(shift).toBeLessThan(0.05);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the hero, the strip and the proof are all in the server HTML", async ({ page }) => {
    // The 2.2.0 title: passes once ci is re-seeded at 2.2.0's merge.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Smart home at your fingertips",
    );
    await expect(cards(page)).toHaveCount(8);
    await expect(page.getByText("182+ Dubai projects")).toBeVisible();
  });

  test("the strip still drifts, since it is CSS", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "the drift check below moves the mouse off the strip");
    await page.mouse.move(0, 0);
    const [a, b] = await drift(page);
    expect(a).not.toBe(b);
  });

  test("a card's link is a plain link", async ({ page }) => {
    const href = await cards(page).first().getByRole("link").getAttribute("href");
    expect(href).toBe("/solutions/lighting");
  });
});

// Runs only in the zoom-200 project: a 1440px laptop at 200% zoom, 720 CSS px.
test.describe("200% zoom @zoom", () => {
  test("the hero fits the width and its copy is readable", async ({ page }) => {
    await page.goto("/");
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Book a site visit" }).first()).toBeVisible();
  });

  test("the proof line stays inside the screen", async ({ page }) => {
    await page.goto("/");
    const line = page.getByText(/4\.8 on Google reviews/).locator("xpath=..");
    const box = (await line.boundingBox())!;
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });

  test("a screen too short to share keeps the strip usable", async ({ page }) => {
    await page.goto("/");
    const height = (await strip(page).boundingBox())!.height;
    expect(height).toBeGreaterThan(120);
  });
});

// Runs only in the forced-colors project.
test.describe("forced colours @forced-colors", () => {
  test("a focused card still shows its tag, bordered", async ({ page }) => {
    await page.goto("/");
    const link = cards(page).first().getByRole("link");
    await page.keyboard.press("Shift");
    await link.focus();
    await expect(tagOf(page, 0)).toHaveCSS("opacity", "1");
    await expect(tagOf(page, 0)).toBeVisible();
    expect(await tagOf(page, 0).evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe(
      "solid",
    );
  });

  test("the pause button stays visible against the page", async ({ page }) => {
    await page.goto("/");
    await expect(pause(page)).toBeVisible();
    const box = (await pause(page).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(24);
  });
});

test.describe("the loop", () => {
  /** Seek the strip's animation to a fraction of one pass, and hold it there. */
  async function seek(page: Page, fraction: number) {
    await track(page).evaluate((el, f) => {
      const [animation] = el.getAnimations();
      if (!animation) throw new Error("the strip is not animating");
      const duration = Number(animation.effect?.getComputedTiming().duration);
      animation.pause();
      animation.currentTime = duration * f;
    }, fraction);
  }

  /** Where the first card of each copy sits, in viewport pixels. */
  const firsts = (page: Page) =>
    strip(page)
      .locator("ul:not([data-lead])")
      .evaluateAll((lists) => lists.map((ul) => ul.firstElementChild!.getBoundingClientRect().x));

  test("has no seam: the copy lands exactly where the first copy started", async ({ page }) => {
    await seek(page, 0);
    const [start] = await firsts(page);
    await seek(page, 1 - 1e-9);
    const [, copyAtEnd] = await firsts(page);
    expect(Math.abs(copyAtEnd! - start!)).toBeLessThan(1);
  });

  test("the first copy's last card meets the second's first, one gap apart", async ({ page }) => {
    const lists = strip(page).locator("ul:not([data-lead])");
    const gap = await lists.evaluateAll(
      ([first, copy]) =>
        copy!.firstElementChild!.getBoundingClientRect().left -
        first!.lastElementChild!.getBoundingClientRect().right,
    );
    expect(Math.abs(gap - 8)).toBeLessThan(1);
  });

  test("a card is 4:3, as the strip's height comes to, or 80% of the strip", async ({ page }) => {
    const box = (await cards(page).first().boundingBox())!;
    const stripBox = (await strip(page).boundingBox())!;
    expect(Math.abs(box.width - cardWidth(stripBox))).toBeLessThan(1);
  });

  test("the two copies are exactly one copy's width apart", async ({ page }) => {
    await seek(page, 0.3);
    const [first, copy] = await firsts(page);
    const width = await strip(page)
      .locator("ul")
      .first()
      .evaluate((ul) => ul.getBoundingClientRect().width);
    expect(Math.abs(copy! - first! - width)).toBeLessThan(1);
  });

  test("drifts slowly: tens of pixels a second, not hundreds", async ({ page }) => {
    const speed = await track(page).evaluate((el) => {
      const [animation] = el.getAnimations();
      const duration = Number(animation!.effect!.getComputedTiming().duration) / 1000;
      return el.getBoundingClientRect().width / 2 / duration;
    });
    expect(speed).toBeGreaterThan(10);
    expect(speed).toBeLessThan(80);
    // 8s a card, eight cards to a pass (2s a card faster than it was).
    const duration = await track(page).evaluate((el) =>
      Number(el.getAnimations()[0]!.effect!.getComputedTiming().duration),
    );
    expect(duration).toBe(64_000);
  });
});

test.describe("every card, with a mouse", () => {
  test.beforeEach(async ({ hasTouch, page }) => {
    test.skip(hasTouch, "hover is a pointer behaviour");
    // The banner covers the first cards on a 1280x720 screen.
    await withConsentDecided(page);
    await page.goto("/");
    await pressPause(page);
    await page.mouse.move(0, 0);
  });

  test("is said by its own words on hover", async ({ page }) => {
    for (const [index, words] of ["View lighting", "View curtains", "View cameras"].entries()) {
      await hoverCard(page, index);
      await expect(label(page)).toHaveCSS("opacity", "1");
      await expect.poll(() => said(page)).toBe(words);
      // The label is for the eye: each card's link keeps its own name.
      await expect(cards(page).nth(index).getByRole("link", { name: words })).toHaveCount(1);
    }
  });

  test("the label takes the pointer's place over the gaps as over the cards", async ({ page }) => {
    await showStrip(page);
    const card = (await cards(page).nth(1).boundingBox())!;
    for (const x of [card.x + card.width / 2, card.x - 4]) {
      await page.mouse.move(x, card.y + 40, { steps: 3 });
      await expect(label(page)).toHaveCSS("opacity", "1");
      const cursor = await page.evaluate(
        ([px, py]) => getComputedStyle(document.elementFromPoint(px!, py!)!).cursor,
        [x, card.y + 40],
      );
      expect(cursor).toBe("none");
    }
  });

  test("a press on it opens the card under it", async ({ page }) => {
    await hoverCard(page, 1);
    await expect(label(page)).toHaveCSS("opacity", "1");
    const at = await middle(label(page));
    await page.mouse.click(at.x, at.y);
    await expect(page).toHaveURL(/\/solutions\/curtains$/);
  });

  test("the label is the light glass, square, linen at 65%, with the dark ink", async ({
    page,
  }) => {
    await hoverCard(page, 0);
    // The tag wears the same, for keyboard focus and a touch screen.
    for (const glass of [label(page), tagOf(page, 0)]) {
      await expect(glass).toHaveCSS("color", "rgb(20, 17, 14)");
      await expect(glass).toHaveCSS("background-color", "rgba(240, 233, 221, 0.65)");
      await expect(glass).toHaveCSS("border-top-left-radius", "0px");
      await expect(glass).toHaveCSS("pointer-events", "none");
      expect(await glass.evaluate((el) => getComputedStyle(el).backdropFilter)).toMatch(
        /blur\(6px\)/,
      );
    }
  });
});

// React turns every eager <img> into a preload in the head, so a picture far
// down the page competed with the hero's ground for the first screen: the
// hardware section's icons and its first picture and the footer's WhatsApp
// logo, until 2026-12-04. Each is lazy now, and the head asks for none.
test("the head preloads no picture from far down the page", async ({ page }) => {
  await page.goto("/");
  const preloads = await page
    .locator('head link[rel="preload"][as="image"]')
    .evaluateAll((links) =>
      links.map((link) => [link.getAttribute("href"), link.getAttribute("imagesrcset")].join(" ")),
    );
  expect(preloads.length).toBeGreaterThan(0);
  for (const far of ["/hero/hardware/", "/whatsapp.svg", "hardware"]) {
    expect(preloads.filter((preload) => preload.includes(far))).toEqual([]);
  }
  // The hero's ground is still among them, at high priority.
  await expect(
    page.locator('head link[rel="preload"][href="/hero/glass/ground.webp"]'),
  ).toHaveAttribute("fetchpriority", "high");
});

// Since the glass (2026-11-14) the largest paint is usually the hero section
// itself: its ground picture, painted as its background. It is 3KB and
// preloaded at high priority, so it lands with the first paint. On an iPhone
// 17 (measured 2026-11-02) the subtitle was the largest; text in the hero
// copy is painted from the server HTML, so it is as good as the h1. Consent decided first: on
// a first visit the cookie banner's paragraph is larger still, which says
// nothing about the hero (consent-boot.spec.ts covers the banner's paint).
test("the largest paint is the hero's copy or an eager strip image, never a lazy one", async ({
  page,
}) => {
  await withConsentDecided(page);
  await page.goto("/", { waitUntil: "load" });
  // The largest paint is decided only once the strip's eager pictures have
  // painted. Read before that and the answer is whatever was largest so far:
  // since the pictures come through the optimiser (Sanity, 2026-11-11), the
  // header sometimes, on a reload with warm assets.
  await page.waitForFunction(() =>
    [
      ...document.querySelectorAll<HTMLImageElement>('[data-hero-strip] img:not([loading="lazy"])'),
    ].every((img) => img.complete && img.naturalWidth > 0),
  );
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  const lcp = await page.evaluate(
    () =>
      new Promise<{
        tag: string;
        id: string;
        loading: string | null;
        src: string;
        inCopy: boolean;
        inStrip: boolean;
      }>((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries() as (PerformanceEntry & { element: Element | null })[];
          const el = entries.at(-1)?.element;
          resolve({
            tag: el?.tagName ?? "",
            id: el?.id ?? "",
            loading: el?.getAttribute("loading") ?? null,
            src: el?.getAttribute("src") ?? "",
            inCopy: Boolean(el?.closest("[data-hero]") && !el.closest("[data-hero-strip]")),
            inStrip: Boolean(el?.closest("[data-hero-strip]")),
          });
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  if (lcp.tag === "SECTION") {
    expect(await hero(page).getAttribute("aria-labelledby")).toBe("hero-title");
    expect(lcp.inStrip).toBe(false);
  } else if (lcp.tag === "H1") {
    expect(lcp.id).toBe("hero-title");
  } else if (lcp.tag === "P") {
    expect(lcp.inCopy).toBe(true);
  } else {
    expect(lcp.tag).toBe("IMG");
    // A strip picture, through our own optimiser since the move to Sanity.
    expect(lcp.inStrip).toBe(true);
    expect(lcp.src).toMatch(/^\/_next\/image\?url=https%3A%2F%2Fcdn\.sanity\.io%2F/);
    expect(lcp.loading).not.toBe("lazy");
  }
});

test("every card's link covers it, and its tag stays inside it", async ({ page }) => {
  await pressPause(page);
  for (const index of [0, 2, 7]) {
    await cards(page).nth(index).getByRole("link").focus();
    const card = (await cards(page).nth(index).boundingBox())!;
    const link = (await cards(page).nth(index).getByRole("link").boundingBox())!;
    expect(Math.abs(link.x - card.x)).toBeLessThan(0.5);
    expect(Math.abs(link.width - card.width)).toBeLessThan(0.5);
    expect(Math.abs(link.height - card.height)).toBeLessThan(0.5);
    const tag = (await tagOf(page, index).boundingBox())!;
    expect(tag.x).toBeGreaterThanOrEqual(card.x);
    expect(tag.y).toBeGreaterThanOrEqual(card.y);
    expect(tag.x + tag.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    expect(tag.y + tag.height).toBeLessThanOrEqual(card.y + card.height + 0.5);
  }
});

test("no faces are left on the page", async ({ page }) => {
  await expect(hero(page).locator("img[src*='s1.png']")).toHaveCount(0);
});

test.describe("under reduced motion, with a mouse", () => {
  test.use({ reducedMotion: "reduce" });

  test("the label's name is swapped with no movement, and View stays all the same", async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, "hover is a pointer behaviour");
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    await showStrip(page);
    const frames = await watchLabel(page);
    const card = (await cards(page).nth(1).boundingBox())!;
    const y = card.y + 40;
    await page.mouse.move(card.x - 60, y);
    await expect(label(page)).toHaveCSS("opacity", "1");
    await frames();
    for (let x = card.x - 60; x < card.x + 60; x += 4) await page.mouse.move(x, y);
    await page.waitForTimeout(200);
    const seen = await frames();
    expectNeverLetGo(seen);
    expectStill(seen, "View ");
    expect(heard(seen)).toEqual(["View lighting", "View curtains"]);
    // Two widths and one place for the name: nothing between.
    expect(new Set(seen.map((frame) => frame.width.toFixed(1))).size).toBeLessThanOrEqual(2);
    const rises = seen.flatMap((frame) => frame.slots.filter((it) => it.now).map((it) => it.rise));
    expect(Math.max(...rises) - Math.min(...rises)).toBeLessThan(0.5);
  });
});

test("from lg the nav's button over the dark hero is the light one, brown-100", async ({
  page,
}) => {
  // The same brown-100 as the strip's light button, not the page's brown-50
  // ground (Shivanshu, 2026-11-14). Once the bar shrinks it is dark again.
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "below lg the bar is the floating capsule");
  await page.evaluate(() => scrollTo(0, 0));
  const cta = page.locator('header a[href="/visit"]');
  await expect(cta).toHaveCSS("background-color", "rgb(240, 233, 221)");
  await expect(cta).toHaveCSS("color", "rgb(20, 17, 14)");
});
