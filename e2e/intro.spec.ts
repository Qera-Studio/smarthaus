import { HOME_PAGE } from "../sanity/seed/home-page";
import {
  blinks,
  expectAccessible,
  watchBlinks,
  withConsentDecided,
  withoutScrollTimelines,
} from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The homepage opening (HomeHero.module.scss, "The opening"), all in within five
 * seconds, and the page's scroll after it. Every other spec runs with it off
 * (e2e/fixtures.ts).
 */
test.use({ intro: true });

const OPENING = /hero-in|hero-word|hero-arrive|nav-in|bar-in/;
/** The opening's own ceiling (WCAG 2.2.2), plus a page's load. */
const OPENING_MS = 7_000;

/** Records when each opening animation starts, by keyframes and element. */
type Start = { name: string; at: number | null; frame: number; el: string };
type Read = Start & { at: number };

/**
 * Every animation start, with its time and the frame its event came in. The time is
 * the timeline's (startTime plus delay), not the event's timeStamp: a stalled main
 * thread sends every start due in the stall at one timeStamp (718ms on CI's iPhone,
 * 2026-12-14). Read off getAnimations() each frame, since a stall can finish an
 * animation before its event, and a finished one leaves the list once data-intro goes.
 * The frame is a rAF count, since one slow frame on CI broke "together" by time
 * (100ms; 2026-11-21).
 */
async function recordStarts(page: Page) {
  await page.addInitScript((source) => {
    const opening = new RegExp(source);
    const starts: Start[] = [];
    const targets: Element[] = [];
    const due = new Map<Element, Map<string, number>>();
    const read = (animations: Animation[]) => {
      for (const animation of animations) {
        const name = (animation as CSSAnimation).animationName ?? "";
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (!opening.test(name) || !target || animation.startTime === null) continue;
        if (!due.has(target)) due.set(target, new Map());
        due
          .get(target)!
          .set(name, Number(animation.startTime) + Number(animation.effect!.getTiming().delay));
      }
    };
    (window as unknown as { __starts: () => Start[] }).__starts = () =>
      starts.map((start, i) => ({
        ...start,
        at: due.get(targets[i]!)?.get(start.name) ?? null,
      }));
    let frame = 0;
    const tick = () => {
      frame += 1;
      read(document.getAnimations());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.addEventListener(
      "animationstart",
      (event) => {
        const el = event.target as HTMLElement;
        starts.push({
          name: event.animationName,
          at: null,
          frame,
          el: `${el.tagName}.${el.className}|${el.parentElement?.tagName}`,
        });
        targets.push(el);
        read(el.getAnimations());
      },
      true,
    );
  }, OPENING.source);
}

/**
 * Freezes the main thread for `ms` once the opening's clock has started, as
 * CI's iPhone did for 718ms (2026-12-14): every start that comes due in it is
 * sent in the one update after it.
 */
async function stallAsItStarts(page: Page, ms: number) {
  await page.addInitScript((ms) => {
    const wait = () => {
      const fade = document.querySelector("h1 span")?.getAnimations()[0];
      if (!fade || fade.startTime === null) return void requestAnimationFrame(wait);
      const until = performance.now() + ms;
      while (performance.now() < until) continue;
    };
    requestAnimationFrame(wait);
  }, ms);
}

/** The opening's starts, each read off the timeline. */
async function starts(page: Page) {
  const list = await page.evaluate(() =>
    (window as unknown as { __starts: () => Start[] })
      .__starts()
      .filter((s) => /hero-in|hero-word|hero-arrive|nav-in|bar-in/.test(s.name)),
  );
  expect(list.filter((s) => s.at === null)).toEqual([]);
  return list as Read[];
}

/** The first start whose element class matches. */
function firstOf(list: Read[], el: RegExp) {
  const found = list.find((s) => el.test(s.el));
  if (!found) throw new Error(`no opening animation on ${el}`);
  return found;
}

/** The time of the first start whose element class matches. */
const startOf = (list: Read[], el: RegExp) => firstOf(list, el).at;

const running = (page: Page) =>
  page.evaluate(
    (source) =>
      document
        .getAnimations()
        .filter((a) => new RegExp(source).test((a as CSSAnimation).animationName ?? ""))
        .filter((a) => a.playState !== "finished").length,
    OPENING.source,
  );

test.describe("the homepage opening", () => {
  test("reveals the title and the subtitle a word at a time", async ({ page }) => {
    await recordStarts(page);
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    const list = await starts(page);
    const title = list.filter((s) => /word.*\|H1$/.test(s.el)).map((s) => s.at);
    const lede = list.filter((s) => /word.*\|P$/.test(s.el)).map((s) => s.at);
    // One per word of the seed's headline and of its line, whatever they say.
    expect(title).toHaveLength(HOME_PAGE.hero.title.split(/\s+/).length);
    expect(lede).toHaveLength(HOME_PAGE.hero.lede.split(/\s+/).length);
    // In reading order: no word starts ahead of the one before it.
    for (const words of [title, lede]) {
      expect([...words].sort((a, b) => a - b)).toEqual(words);
    }
    expect(title.at(-1)! - title[0]!).toBeGreaterThan(300);
    expect(lede.at(-1)! - lede[0]!).toBeGreaterThan(600);
  });

  // And through a freeze, as on CI's iPhone (2026-12-14): the order is the timeline's.
  // 1.5s outlasts the email field's and the proofs' delays, on any machine.
  for (const stall of [0, 1_500]) {
    test(`plays in order: title, subtitle, the email field with the strip and nav, then the proofs${stall ? ", through a stalled main thread" : ""}`, async ({
      page,
    }) => {
      await recordStarts(page);
      if (stall) await stallAsItStarts(page, stall);
      await page.goto("/");
      await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
      const list = await starts(page);

      const title = startOf(list, /word.*\|H1$/);
      const lede = startOf(list, /word.*\|P$/);
      // The email field took the CTAs' place and step (2026-11-14).
      const ctas = startOf(list, /leadForm/);
      const proof = startOf(list, /proof/);

      expect(lede).toBeGreaterThan(title);
      expect(ctas).toBeGreaterThan(lede);
      // Sent a frame apart at worst: counted in frames, so one slow frame
      // cannot pull them apart.
      const ctasFrame = firstOf(list, /leadForm/).frame;
      for (const together of [/track/, /^HEADER\./, /^ASIDE\./]) {
        expect(Math.abs(firstOf(list, together).frame - ctasFrame)).toBeLessThanOrEqual(1);
      }
      expect(proof).toBeGreaterThan(ctas);
    });
  }

  // Parsed in passes, each piece's clock started with its pass: on CI's phones the nav
  // and the bar started two frames early (2026-12-12). Now held at `parsing` (splash-boot.ts).
  test("runs on one clock where a slow device parses the page in passes", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "the CPU throttle is Chromium's");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const clocks = () =>
      page.evaluate(
        (source) =>
          document
            .getAnimations()
            .filter((a) => new RegExp(source).test((a as CSSAnimation).animationName ?? ""))
            .map((a) => ({
              on: ((a.effect as KeyframeEffect).target as Element).getAttribute("class") ?? "",
              at: a.startTime,
            })),
        OPENING.source,
      );
    await expect
      .poll(async () => {
        const list = await clocks();
        return (
          list.every((c) => c.at !== null) &&
          [/leadForm/, /track/, /_nav\b/, /_bar\b/].every((on) => list.some((c) => on.test(c.on)))
        );
      })
      .toBe(true);
    // Within half a frame: one frame stamps up to 0.03ms apart, a pass later 16.6ms or more.
    const list = await clocks();
    const at = list.map((c) => c.at as number);
    expect(Math.max(...at) - Math.min(...at), JSON.stringify(list)).toBeLessThan(8);
  });

  test("everything is in, at full opacity, within about four seconds", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(4_000);
    expect(await running(page)).toBe(0);
    for (const target of [
      page.getByRole("heading", { level: 1 }),
      page.getByRole("link", { name: "Book a site visit" }).first(),
      page.locator("[data-hero-strip]"),
      page.locator("header").first(),
    ]) {
      await expect(target).toHaveCSS("opacity", "1");
    }
  });

  // Held at their ends until data-intro goes: some words blinked out for one
  // last frame in WebKit when each let go by itself (checklist 221, 2026-12-21).
  test("no piece blinks as it lands, and every one is let go after", async ({ page }) => {
    await watchBlinks(page, /hero-in|hero-word|nav-in|bar-in/);
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", { timeout: OPENING_MS });
    const seen = await blinks(page);
    expect(seen.watched).toBeGreaterThan(15);
    expect(seen.blinks).toEqual([]);
    const held = await page.evaluate(
      (source) =>
        document
          .getAnimations()
          .filter((a) => new RegExp(source).test((a as CSSAnimation).animationName ?? "")).length,
      OPENING.source,
    );
    expect(held).toBe(0);
  });

  // The script that lets them go can come after they have all landed. Held for
  // good, the nav would stand over the footer, where it hides.
  test("lets go on a slow connection too, whose script comes after it is over", async ({
    page,
  }) => {
    let send = () => {};
    const late = new Promise<void>((done) => (send = done));
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await late;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => running(page)).toBeGreaterThan(0);
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    await expect(page.locator("html")).toHaveAttribute("data-intro", "");
    send();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", { timeout: 15_000 });
  });

  test("the strip ends where it rests, with its drift running", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    const strip = page.locator("[data-hero-strip]");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");
    // The first card about at the edge and the drift one running animation: nothing jumped.
    const firstCard = await strip.locator("li").first().boundingBox();
    expect(firstCard!.x).toBeLessThanOrEqual(0);
    expect(firstCard!.x).toBeGreaterThan(-firstCard!.width);
    const drifting = await strip.evaluate(
      (el) => el.firstElementChild?.getAnimations()[0]?.playState,
    );
    expect(drifting).toBe("running");
  });

  test("the rail runs past: two cards go off the far edge before the first comes to rest", async ({
    page,
  }) => {
    await page.goto("/");
    const at = (fraction: number) =>
      page.locator("[data-hero-strip] > div").evaluate((track, f) => {
        const arrive = track
          .getAnimations()
          .find((a) => (a as CSSAnimation).animationName.endsWith("hero-arrive"))!;
        arrive.pause();
        arrive.currentTime = 800 + 1600 * f;
        const card = (selector: string) => track.querySelector(selector)!.getBoundingClientRect().x;
        return { lead: card("ul[data-lead] > li"), first: card("ul > li") };
      }, fraction);
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    const start = await at(0);
    const leadCards = start.first - start.lead;
    // The first lead card sets off from the screen's right edge, give or take
    // the drift's clock.
    expect(Math.abs(start.lead - width)).toBeLessThan(width / 2);
    expect(leadCards).toBeGreaterThan(0);
    // A fifth of the way through its time, most of the way there: it starts
    // really fast.
    const early = await at(0.2);
    expect(early.first).toBeLessThan(start.first - (start.first - (await at(0.999)).first) * 0.6);
  });

  test("hovering the strip does not hold the opening up", async ({ page, hasTouch }) => {
    test.skip(hasTouch, "hover is a pointer behaviour");
    await page.goto("/");
    const box = (await page.locator("[data-hero-strip]").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");
  });

  test("passes axe once it is in", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    await expectAccessible(page);
  });

  test.describe("under reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("nothing arrives: the page is simply there", async ({ page }) => {
      await recordStarts(page);
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(1_000);
      expect(await starts(page)).toEqual([]);
    });
  });

  test("a soft navigation back to the homepage finds it at rest", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);

    await page.evaluate(
      () => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true),
    );
    await page.locator("footer").getByRole("link", { name: "About", exact: true }).first().click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");

    // Home by the footer's logo too: the nav's own transitions are not under
    // test here (nav-footer.spec.ts and nav-shrink.spec.ts have them).
    await page.locator("footer").getByRole("link", { name: "Smarthaus, home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-hero]")).toBeVisible();
    // Still the same document, so this was a soft navigation, not a reload.
    expect(
      await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument),
    ).toBe(true);
    expect(await running(page)).toBe(0);
  });

  test("a reload plays it again", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-intro", "");
  });

  test.describe("behind the splash", () => {
    test.use({ splash: true });

    // A paused animation still fires animationstart, so the proof is the title's fade
    // still at its start as the splash lets go (show to done inside the grace).
    test("holds at its start until the splash lets the page through", async ({ page }) => {
      await page.addInitScript(() => {
        new MutationObserver(() => {
          const w = window as unknown as { __held?: number | null };
          const state = document.documentElement.dataset.splash;
          if (w.__held !== undefined || !state || state === "show") return;
          const fade = document.querySelector("h1 span")?.getAnimations()[0];
          w.__held = fade ? Number(fade.currentTime) : null;
        }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-splash"] });
      });
      await page.goto("/");
      await expect.poll(() => running(page), { timeout: OPENING_MS + 3_000 }).toBe(0);
      const held = await page.evaluate(
        () => (window as unknown as { __held?: number | null }).__held,
      );
      expect(held).toBe(0);
    });
  });
});

test.describe("the page's scroll", () => {
  test.beforeEach(async ({ page }) => {
    // The banner floats over the foot of the screen, over the strip's top.
    await withConsentDecided(page);
    await page.goto("/");
    await expect.poll(() => running(page), { timeout: OPENING_MS }).toBe(0);
  });

  const drift = (page: Page) =>
    page.locator("[data-hero-strip]").evaluate((el) => {
      const [animation] = el.firstElementChild!.getAnimations();
      return {
        at: Number(animation!.currentTime),
        // The drift's own clock, not performance.now(), which runs ahead of the
        // timeline by up to a slow frame (101ms on a busy runner, 2026-12-21).
        timeline: Number(document.timeline.currentTime),
        paused: animation!.playState === "paused",
        rate: animation!.playbackRate,
        duration: Number(animation!.effect!.getComputedTiming().duration),
      };
    });
  type Drift = Awaited<ReturnType<typeof drift>>;

  /** What the scroll added, in ms of the drift's clock, within half a pass. */
  const added = (before: Drift, after: Drift) => {
    // The drift's own run in the time, at its own rate: a crawl under the
    // pointer (StripControls, HOVER_RATE).
    const clock = before.paused ? 0 : (after.timeline - before.timeline) * before.rate;
    const raw = after.at - before.at - clock;
    const d = after.duration;
    return ((((raw + d / 2) % d) + d) % d) - d / 2;
  };

  // Off the strip, so hover does not hold the drift and muddy the clock.
  test.beforeEach(async ({ page }) => page.mouse.move(1, 1));

  // From lg it glided the strip on and back until 2026-12-21 (Shivanshu).
  test("leaves the strip to its drift at every width, its speed and its place", async ({
    page,
  }) => {
    const strip = page.locator("[data-hero-strip]");
    for (const top of [300, 0]) {
      const before = await drift(page);
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
      // As long as a glide ran: one would have added seconds of drift by now.
      await page.waitForTimeout(700);
      await expect(strip).not.toHaveAttribute("data-gliding", "");
      const after = await drift(page);
      expect(after.rate).toBe(before.rate);
      expect(after.paused).toBe(false);
      // Only its own clock moved it: nothing left but rounding (0 in every read measured).
      expect(Math.abs(added(before, after))).toBeLessThan(1);
    }
  });

  test("the photographs slide down through their cards, slower than the page", async ({ page }) => {
    const supported = await page.evaluate(() => CSS.supports("animation-timeline: scroll()"));
    test.skip(!supported, "no scroll timelines in this engine: the photographs sit still");
    const image = page.locator("[data-hero-strip] img").first();
    const offset = () =>
      image.evaluate((el) => {
        const card = el.closest("li")!.getBoundingClientRect();
        return el.getBoundingClientRect().top - card.top;
      });
    const start = await offset();
    expect(start).toBeLessThan(0);
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const later = await offset();
    expect(later).toBeGreaterThan(start);
    expect(later).toBeLessThanOrEqual(0);
  });

  test("where there are no scroll timelines, the photographs sit still, filling their cards", async ({
    page,
  }) => {
    await withoutScrollTimelines(page);
    const image = page.locator("[data-hero-strip] img").first();
    const fit = () =>
      image.evaluate((el) => {
        const frame = el.parentElement!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return {
          top: Math.round(box.top - frame.top),
          spare: Math.round(box.height - frame.height),
        };
      });
    expect(await fit()).toEqual({ top: 0, spare: 0 });
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await fit()).toEqual({ top: 0, spare: 0 });
  });
});

test.describe("the strip's cards", () => {
  test("from lg, a card is at most 30vw wide", async ({ page }) => {
    await page.goto("/");
    const width = await page.evaluate(() => window.innerWidth);
    test.skip(width < 1024, "below lg the cards keep their size");
    const card = await page
      .locator("[data-hero-strip] li")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width);
    // It gives way to the copy on a short screen, as it always has.
    expect(card).toBeLessThanOrEqual(width * 0.3 + 1);
  });
});
