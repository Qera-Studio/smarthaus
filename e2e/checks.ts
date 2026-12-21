import AxeBuilder from "@axe-core/playwright";
import { buildConsentRecord, CONSENT_COOKIE } from "../src/lib/consent";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * The checks every page suite makes, in one place so they cannot drift apart.
 * Before this file there were twelve copies of the axe call, nine of the
 * overflow check in three different strengths, and eleven em-dash checks, some
 * reading `innerText` (which skips a closed <details>) and some `textContent`.
 * Each helper here is the strictest of the versions it replaced.
 *
 * Specs import AxeBuilder only through this file (eslint.config.mjs), so a new
 * suite cannot quietly run a narrower axe than the rest.
 */

/**
 * axe with every rule it ships, best-practice included: no tag filter, which
 * is what every suite ran before. A filter would narrow it silently.
 *
 * On failure the full violations are attached to the report, and the message
 * lists each rule with the elements it flagged.
 *
 * `cycle` is for a scan of something that never settles: the name its
 * animations share ("works-"), left out of the wait below. Everything else on
 * the page is still waited for.
 */
export async function expectAccessible(
  page: Page,
  options: { include?: string; cycle?: string } = {},
) {
  // Scan the settled state, not a frame of a transition. axe reads computed
  // colours at one instant, so a label caught half way through its light-to-
  // dark swap is measured as the blend: on 2026-09-27 the back-to-top label
  // failed color-contrast on Galaxy S24 under load and passed at 0, 300 and
  // 1500ms when probed alone. Transitions are waited for, and CSS animations
  // that end on the clock, as an entrance's fade does: on 2026-12-13 the
  // chat's title failed at 1.25:1 on iPhone 17, scanned a tenth of the way
  // into the panel's fade-in (CI run 49111731701). Scroll-driven and looping
  // animations never finish and are the resting state.
  await expect
    .poll(
      () =>
        page.evaluate(
          (cycle) =>
            document
              .getAnimations()
              .filter(
                (a) =>
                  a.playState === "running" &&
                  (a instanceof CSSTransition ||
                    (a instanceof CSSAnimation &&
                      a.timeline instanceof DocumentTimeline &&
                      Number.isFinite(Number(a.effect?.getComputedTiming().endTime)) &&
                      !(cycle && a.animationName.includes(cycle)))),
              ).length,
          options.cycle,
        ),
      {
        message: "CSS transitions or animations still running before the axe scan",
        timeout: 5_000,
      },
    )
    .toBe(0);
  let builder = new AxeBuilder({ page });
  if (options.include) builder = builder.include(options.include);
  const { violations } = await builder.analyze();
  await leaveMeasuredContrast(page, violations);
  if (violations.length > 0) {
    await test.info().attach("axe violations", {
      body: JSON.stringify(violations, null, 2),
      contentType: "application/json",
    });
  }
  expect(
    violations.map(
      (violation) =>
        `${violation.id}: ${violation.help} (${violation.nodes
          .map((node) => node.target.join(" "))
          .join(", ")})`,
    ),
    "axe violations",
  ).toEqual([]);
}

/**
 * The nav's links at rest, from lg, on the homepage's dark hero. axe measures
 * them against the page's light ground, since the hero's glass is drawn
 * beneath the page where it does not look, and fails them at 1.1:1 though
 * they read at 4.5:1 or better on the glass. e2e/nav-hero-contrast.spec.ts
 * measures what is painted under each, so their colour-contrast results, and
 * only those, are left to it; every other rule still runs on them.
 */
export const NAV_OVER_HERO = "[data-site-nav] ul:not([data-menu-panel] *) > li > :is(a, button)";

/**
 * The stats statement's words while its scroll fill has not reached them, at
 * 30% by Shivanshu's decision (docs/launch-gate/accepted-risks.md, the
 * 2026-12-14 row): "It isn't meant to be read until it's scrolled and
 * filled." A page-wide scan catches it wherever the page happens to be, so
 * its colour-contrast results are left out while a word is still faint, and
 * only then; e2e/stats.spec.ts scans the line filled, where every result
 * counts.
 */
export const FAINT_STATEMENT = "[data-stats-statement] *";

async function leaveMeasuredContrast(
  page: Page,
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
) {
  const contrast = violations.find((violation) => violation.id === "color-contrast");
  if (!contrast) return;
  const measured = await page.evaluate(
    ({ targets, selector, faint }) => {
      const nav = document.querySelector("[data-site-nav]");
      const overHero =
        matchMedia("(min-width: 1024px)").matches &&
        document.querySelector("[data-hero]") !== null &&
        nav !== null &&
        !nav.hasAttribute("data-stuck");
      return targets.map((target) => {
        const element = document.querySelector(target);
        if (!element) return false;
        if (element.matches(faint)) return Number(getComputedStyle(element).opacity) < 1;
        return overHero && Boolean(element.closest(selector));
      });
    },
    {
      targets: contrast.nodes.map((node) => String(node.target[0])),
      selector: NAV_OVER_HERO,
      faint: FAINT_STATEMENT,
    },
  );
  contrast.nodes = contrast.nodes.filter((_, i) => !measured[i]);
  if (contrast.nodes.length === 0) violations.splice(violations.indexOf(contrast), 1);
}

/**
 * The document is no wider than the viewport. `clientWidth`, not
 * `innerWidth`: innerWidth includes a classic scrollbar, so comparing against
 * it hid up to its width of overflow, and some copies added a further pixel.
 */
export async function expectNoHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, `the page is ${scroll - client}px wider than the viewport`).toBeLessThanOrEqual(
    client,
  );
}

/**
 * Drops every `@supports (animation-timeline: …)` rule from the page's
 * stylesheets, nested ones included, which is what an engine without scroll
 * timelines does with them. Chromium and WebKit both have them (2026-12-12),
 * and neither can turn them off, so without this the still fallback behind
 * each parallax is never drawn in a test.
 */
export async function withoutScrollTimelines(page: Page) {
  const dropped = await page.evaluate(() => {
    let count = 0;
    const walk = (owner: CSSStyleSheet | CSSGroupingRule) => {
      for (let i = owner.cssRules.length - 1; i >= 0; i -= 1) {
        const rule = owner.cssRules[i]!;
        if (rule instanceof CSSSupportsRule && rule.conditionText.includes("animation-timeline")) {
          owner.deleteRule(i);
          count += 1;
        } else if (rule instanceof CSSGroupingRule) {
          walk(rule);
        }
      }
    };
    for (const sheet of document.styleSheets) walk(sheet);
    return count;
  });
  expect(dropped, "no scroll-timeline rule found to drop").toBeGreaterThan(0);
}

/**
 * No em dash anywhere in the scope, the house copy rule. `textContent`, not
 * `innerText`: a closed <details> hides its answer from the rendered text, and
 * that is exactly the copy most likely to be pasted in from elsewhere. And the
 * words a screen reader or a hover reads that are not text: `aria-label`,
 * `alt` and `title` (the logo's label carried one on every page until
 * 2026-12-04, unseen by a check of text alone).
 */
export async function expectNoEmDash(scope: Locator) {
  const text = await scope.evaluate((root) => {
    const said = [...root.querySelectorAll("[aria-label], [alt], [title]")].flatMap((el) =>
      ["aria-label", "alt", "title"].map((name) => el.getAttribute(name) ?? ""),
    );
    return [root.textContent ?? "", ...said].join(" ");
  });
  const at = text.indexOf("—");
  expect(
    at,
    at < 0 ? "no em dash" : `em dash in: "${text.slice(Math.max(0, at - 40), at + 40).trim()}"`,
  ).toBe(-1);
}

/**
 * The page has hydrated: its client components are live. The consent shell
 * marks <html data-consent-ready> in its mount effect, on every page and
 * whether or not a choice is on file, so the mark means React has run.
 *
 * It used to wait for the consent banner itself, but the banner is now in the
 * server HTML (src/lib/consent-boot.ts), so it is attached before hydration
 * and no longer proves anything.
 *
 * For tests of client behaviour (focus moving to an error, a client-side route
 * change). Without it, a tap on CI's slower WebKit runner can land before
 * hydration and exercise the no-JavaScript path instead of the one asserted.
 */
export async function expectHydrated(page: Page) {
  await expect(page.locator("html[data-consent-ready]")).toBeAttached({ timeout: 15_000 });
}

/**
 * The cookie banner has come in and takes presses. It waits a moment after the
 * page has hydrated, laid out but unseen and inert, and stays inert until it
 * has been up long enough to be read (ConsentShell). Playwright calls that
 * waiting banner visible, since it has a box, so "visible" is not the check.
 */
export async function bannerHere(page: Page) {
  await expect(
    page.locator("[data-consent-banner]:not([inert])"),
    "the cookie banner never came in",
  ).toBeVisible({ timeout: 15_000 });
}

/**
 * A consent choice already on file, so the banner never mounts. For tests
 * whose subject is the page's own layout: the footer makes room above its
 * wordmark while the banner shows (Footer.module.scss), which is right for a
 * visitor and noise for a geometry test. The record comes from the app's own
 * builder, so it cannot drift from what the site writes.
 */
export async function withConsentDecided(page: Page) {
  const url = test.info().project.use.baseURL ?? "http://127.0.0.1:3210";
  await page.context().addCookies([
    {
      name: CONSENT_COOKIE,
      value: encodeURIComponent(JSON.stringify(buildConsentRecord(false))),
      url,
    },
  ]);
}

/**
 * The questions' way on to /faq, as a solution's page, About and Contact share
 * it (Shivanshu, 2026-12-19): the site's own button, after the answers. From lg
 * it stands at the section's foot, level with the last answer's, on the title's
 * side; below lg it follows the answers.
 */
export async function expectFaqButton(button: Locator, page: Page) {
  // The solid button's brown-950, its words not underlined.
  await expect(button).toHaveCSS("background-color", "rgb(10, 8, 7)");
  await expect(button).toHaveCSS("text-decoration-line", "none");
  const { side, last, foot, after } = await button.evaluate((el) => {
    const section = el.closest("section")!;
    const self = el.getBoundingClientRect();
    const title = section.querySelector("h2")!.getBoundingClientRect();
    const answers = [...section.querySelectorAll("details")];
    const end = answers.at(-1)!;
    const rtl = document.documentElement.dir === "rtl";
    return {
      side: rtl ? title.right - self.right : self.left - title.left,
      last: end.getBoundingClientRect().bottom,
      foot: self,
      after: Boolean(end.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(after, "the button comes after the answers").toBe(true);
  expect(Math.abs(side), "on the title's side").toBeLessThanOrEqual(1);
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    expect(Math.abs(foot.bottom - last), "level with the last answer").toBeLessThanOrEqual(2);
  } else {
    expect(foot.top, "under the last answer").toBeGreaterThan(last);
  }
}

/**
 * WCAG's contrast ratio between two sRGB colours given as 0 to 255 channels,
 * for what axe does not measure: an icon, or a state only a pointer brings.
 */
export function contrast(a: number[], b: number[]) {
  const lum = (c: number[]) =>
    c
      .slice(0, 3)
      .map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A computed colour's channels, alpha last when it has one. */
export const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);

/** Hides whatever is fixed or sticky over `box`, so a picture of it is all its own. */
export const clearOver = (box: Locator) =>
  box.evaluate((el) => {
    for (const other of document.querySelectorAll<HTMLElement>("body *"))
      if (!el.contains(other) && /fixed|sticky/.test(getComputedStyle(other).position))
        for (const part of [other, ...other.querySelectorAll<HTMLElement>("*")])
          if (!part.contains(el)) part.style.visibility = "hidden";
  });

/**
 * Every line of text in `box`, read back from a picture of it: letters have
 * edges, and a gradient has none. The page can hold the words, sized, coloured
 * and at full opacity, and the browser still not draw them: Elevate's card stood
 * as a bare gradient in Shivanshu's (2026-12-21), which no computed style shows.
 */
export async function expectWordsDrawn(page: Page, box: Locator, at = "") {
  await clearOver(box);
  // The middle of the screen, by hand: scrollIntoViewIfNeeded keeps to the page's
  // scroll padding and left a Galaxy's card with its head cut off.
  const { top, height, screen } = await box.evaluate((el) => {
    const { top, height } = el.getBoundingClientRect();
    scrollBy({ top: top - (innerHeight - height) / 2, behavior: "instant" });
    return { top: el.getBoundingClientRect().top, height, screen: innerHeight };
  });
  expect(Math.min(top, screen - top - height), "the box is not wholly on screen").toBeGreaterThan(
    -1,
  );
  const lines = await box.evaluate((el) => {
    const origin = el.getBoundingClientRect();
    const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const found = [];
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      if (!node.textContent!.trim() || !node.parentElement!.checkVisibility()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2);
      for (const r of rects)
        found.push({
          text: node.textContent!.trim(),
          letters: node.textContent!.replace(/\s/g, "").length / rects.length,
          box: [r.x - origin.x, r.y - origin.y, Math.ceil(r.width), Math.ceil(r.height)],
        });
    }
    return found;
  });
  expect(lines.length, "no words in it at all").toBeGreaterThan(3);
  const png = await page.screenshot({ clip: (await box.boundingBox())!, scale: "css" });
  const edges = await page.evaluate(
    async ({ b64, boxes }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", {
        willReadFrequently: true,
      })!;
      context.drawImage(bitmap, 0, 0);
      return boxes.map(([x, y, width, height]) => {
        const { data } = context.getImageData(x!, y!, width!, height!);
        let count = 0;
        for (let i = 4; i < data.length; i += 4)
          if ((i / 4) % width! && Math.abs(data[i]! - data[i - 4]!) > 40) count++;
        return count;
      });
    },
    { b64: png.toString("base64"), boxes: lines.map((line) => line.box) },
  );
  // A letter is several edges a row over several rows: one each is the least.
  const bare = lines.filter((line, i) => edges[i]! < line.letters).map((line) => line.text);
  expect(bare, `words the browser did not draw${at && `, ${at}`}`).toEqual([]);
}

/**
 * The contrast of words set on a picture, which axe cannot see through. Hides
 * the words and whatever is fixed or sticky over them, and returns a reading to
 * take as often as the picture moves: each line of each of `texts` in `box`, its
 * ink at its own opacity over the mean of the pixels under it.
 *
 * Under the words, not across the element. A line's box runs the full width of
 * its card, and averaged over all of that a name on a light corner read 4.57:1
 * where the pixels under its letters gave 3.74 (2026-12-19).
 */
export async function wordsOnPicture(page: Page, box: Locator, texts: string) {
  await box.scrollIntoViewIfNeeded();
  const lines = await box.evaluate((el, texts) => {
    const origin = el.getBoundingClientRect();
    return Array.from(el.querySelectorAll<HTMLElement>(texts), (text) => {
      const range = document.createRange();
      range.selectNodeContents(text);
      const style = getComputedStyle(text);
      const ink = style.color.match(/[\d.]+/g)!.map(Number);
      let opacity = 1;
      for (let at: Element | null = text; at && at !== el.parentElement; at = at.parentElement)
        opacity *= Number(getComputedStyle(at).opacity);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.66);
      return Array.from(range.getClientRects(), (r) => ({
        text: text.textContent!.trim().slice(0, 30),
        x: r.x - origin.x,
        y: r.y - origin.y,
        width: r.width,
        height: r.height,
        ink: ink.slice(0, 3),
        // A colour with an alpha of its own is as faint as an opacity.
        opacity: opacity * (ink[3] ?? 1),
        floor: large ? 3 : 4.5,
      }));
    }).flat();
  }, texts);
  expect(lines.length, `nothing to read in ${texts}`).toBeGreaterThan(0);

  await clearOver(box);
  await box.evaluate((el, texts) => {
    for (const text of el.querySelectorAll<HTMLElement>(texts)) text.style.visibility = "hidden";
  }, texts);

  return async () => {
    const png = await page.screenshot({ clip: (await box.boundingBox())!, scale: "css" });
    const grounds = await page.evaluate(
      async ({ b64, lines }) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(bitmap, 0, 0);
        return lines.map(({ x, y, width, height }) => {
          const { data } = context.getImageData(x, y, Math.ceil(width), Math.ceil(height));
          const sum = [0, 0, 0];
          for (let i = 0; i < data.length; i += 4)
            for (let k = 0; k < 3; k++) sum[k]! += data[i + k]!;
          // Off the screenshot's edge the canvas is clear, and a clear pixel
          // would read as black and pass.
          const clear = data.some((v, i) => i % 4 === 3 && v !== 255);
          return clear ? null : sum.map((v) => v / (data.length / 4));
        });
      },
      { b64: png.toString("base64"), lines },
    );
    return lines.map(({ text, ink, opacity, floor }, i) => {
      const ground = grounds[i];
      if (!ground) throw new Error(`"${text}" is not wholly on screen`);
      const seen = ink.map((v, k) => v * opacity + ground[k]! * (1 - opacity));
      return { text, floor, ratio: contrast(seen, ground) };
    });
  };
}

/** Fails on each line a reading finds under its floor, and says which. */
export function expectLegible(reading: { text: string; floor: number; ratio: number }[], at = "") {
  for (const { text, floor, ratio } of reading) {
    expect
      .soft(ratio, `"${text}" at ${ratio.toFixed(2)}:1${at && `, ${at}`}`)
      .toBeGreaterThanOrEqual(floor);
  }
}

/**
 * The Elevate package card, on the homepage and on /packages: every line
 * against the standards section's picture under it (Shivanshu, 2026-12-15), at
 * rest and, with a mouse, through the turns its ground makes under one
 * (2026-12-19). Its two sheets come round together every 234s on /packages, so
 * the readings are spread over all of that; the homepage's are quicker, every
 * 20s, and the same readings fall all through that.
 */
export async function expectElevateLegible(page: Page, mouse: boolean) {
  const card = page.locator('[data-tone="image"]');
  await card.scrollIntoViewIfNeeded();
  // Painted, not only named: the brown under it would pass on its own.
  await card.evaluate(async (el) => {
    const image = new Image();
    image.src = getComputedStyle(el).backgroundImage.match(/url\("(.+?)"\)/)![1]!;
    await image.decode();
  });
  const read = await wordsOnPicture(
    page,
    card,
    ":scope > :is(h2, h3), :scope > p > span, :scope > p:not(:has(span)), :scope > ul > li",
  );
  const rest = await read();
  // On a phone /packages shows the card without its list (2026-12-20): its
  // name, tagline, home size, the price's label and the price are left.
  expect(rest.length).toBeGreaterThan((await card.locator("ul").isVisible()) ? 8 : 4);
  expectLegible(rest, "at rest");
  if (!mouse) return;

  await card.hover();
  await expect
    .poll(() => card.evaluate((el) => getComputedStyle(el, "::before").opacity))
    .toBe("1");
  for (let turn = 0; turn < 234_000; turn += 13_000) {
    const turned = await card.evaluate((el, turn) => {
      const sheets = el
        .getAnimations({ subtree: true })
        .filter((a) => /tier-turn/.test((a as CSSAnimation).animationName));
      for (const sheet of sheets) {
        sheet.pause();
        sheet.currentTime = turn;
      }
      return sheets.length;
    }, turn);
    expect(turned).toBe(2);
    expectLegible(await read(), `${turn / 1000}s into its turn`);
  }
}

/**
 * Notes every piece an animation brings in that is faint again once it should
 * be all but there: WebKit drew the first frame of some as their last, a blink
 * (checklist 221, 2026-12-21). Call before the page loads; `names` picks the
 * animations by their keyframes' names.
 *
 * Judged on the page's own timeline, not by comparing one frame with the last,
 * so a slow machine that draws few frames sees fewer blinks and never a false
 * one. The word and its animation, in the order they were caught.
 */
export async function watchBlinks(page: Page, names: RegExp) {
  await page.addInitScript((source) => {
    const wanted = new RegExp(source);
    const there = new Map<Element, { at: number; name: string }>();
    const blinks = new Set<string>();
    Object.assign(window, { __blinks: () => ({ watched: there.size, blinks: [...blinks] }) });
    const look = () => {
      const now = Number(document.timeline.currentTime);
      for (const animation of document.getAnimations()) {
        const name = (animation as CSSAnimation).animationName ?? "";
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (!wanted.test(name) || !target || animation.startTime === null) continue;
        const { delay, duration } = animation.effect!.getComputedTiming();
        const at = Number(animation.startTime) + Number(delay) + Number(duration) * 0.95;
        there.set(target, { at, name });
      }
      for (const [el, { at, name }] of there) {
        if (now >= at && el.isConnected && Number(getComputedStyle(el).opacity) < 0.5)
          blinks.add(`${name} on ${el.textContent?.slice(0, 40)}`);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, names.source);
}

/** What `watchBlinks` has caught, and over how many pieces. */
export const blinks = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __blinks: () => { watched: number; blinks: string[] } }).__blinks(),
  );
