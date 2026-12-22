import AxeBuilder from "@axe-core/playwright";
import { buildConsentRecord, CONSENT_COOKIE } from "../src/lib/consent";
import { expect, test, type Locator, type Page } from "./fixtures";

// The checks every page suite makes, in one place so they cannot drift apart: each is the
// strictest of the copies it replaced. Specs import AxeBuilder only through here
// (eslint.config.mjs), so no suite can quietly run a narrower axe than the rest.

/**
 * The rules axe ships switched off that this site is held to: 2.5.8's 24px target floor, which
 * CLAUDE.md claims for every page, and an id used twice, anywhere, which breaks a label, a
 * reference or a link to it (gaps 26 and 73). Label in name (2.5.3) is on by default.
 */
export const SWITCHED_ON = ["target-size", "duplicate-id", "duplicate-id-active"] as const;

/**
 * axe with every rule it ships, best-practice included, and SWITCHED_ON: a tag filter would
 * narrow it silently.
 * `cycle` names the animations of something that never settles ("works-"), left out of the wait
 * below; everything else is still waited for.
 */
export async function expectAccessible(
  page: Page,
  options: { include?: string; cycle?: string } = {},
) {
  // The settled state: axe reads colours at one instant, so a fade is measured as the blend
  // (back-to-top on Galaxy S24, 2026-09-27; the chat's title at 1.25:1 on iPhone 17, 2026-12-13,
  // CI run 49111731701). Scroll-driven and looping animations never finish: they are at rest.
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
  let builder = new AxeBuilder({ page }).options({
    rules: Object.fromEntries(SWITCHED_ON.map((rule) => [rule, { enabled: true }])),
  });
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
 * The nav's links at rest, from lg, on the homepage's dark hero: axe cannot see the glass and
 * fails them at 1.1:1 on the light ground. e2e/nav-hero-contrast.spec.ts measures them painted,
 * so their colour-contrast results alone are left to it.
 */
export const NAV_OVER_HERO = "[data-site-nav] ul:not([data-menu-panel] *) > li > :is(a, button)";

/**
 * The stats statement's words before its scroll fill reaches them, at 30% by Shivanshu's decision
 * (docs/launch-gate/accepted-risks.md, 2026-12-14): their colour-contrast results are left out
 * only while a word is faint; e2e/stats.spec.ts scans the line filled.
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

// `clientWidth`, not `innerWidth`, which includes a classic scrollbar and hid that much overflow.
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
 * Drops every `@supports (animation-timeline: …)` rule, as an engine without scroll timelines
 * does: Chromium and WebKit both have them (2026-12-12), so otherwise no test draws the fallback.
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
 * No em dash, the house copy rule. `textContent`, not `innerText`, which skips a closed <details>;
 * and `aria-label`, `alt` and `title`, since the logo's label carried one on every page until
 * 2026-12-04, unseen by a check of text alone.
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
 * Hydrated: the consent shell marks <html data-consent-ready> in its mount effect on every page.
 * (The banner itself is server HTML now, so it proves nothing.) Without this, a tap on CI's slower
 * WebKit can land before hydration and test the no-JavaScript path instead.
 */
export async function expectHydrated(page: Page) {
  await expect(page.locator("html[data-consent-ready]")).toBeAttached({ timeout: 15_000 });
}

/**
 * The cookie banner has come in and takes presses. It waits laid out, unseen and inert
 * (ConsentShell), which Playwright calls visible, so "visible" alone is not the check.
 */
export async function bannerHere(page: Page) {
  await expect(
    page.locator("[data-consent-banner]:not([inert])"),
    "the cookie banner never came in",
  ).toBeVisible({ timeout: 15_000 });
}

/**
 * A choice already on file, so the banner never mounts: the footer makes room for it, noise for a
 * geometry test. Built by the app's own builder, so it cannot drift from what the site writes.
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
 * The questions' button to /faq on a solution's page, About and Contact (Shivanshu, 2026-12-19):
 * after the answers on the title's side, from lg level with the last answer's foot.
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

/** WCAG's contrast ratio of two 0 to 255 sRGB colours, for what axe does not measure. */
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
 * Every line of text in `box`, read back from a picture of it, since letters have edges: Elevate's
 * card stood as a bare gradient in Shivanshu's browser (2026-12-21), which no computed style shows.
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
 * The contrast of words on a picture, which axe cannot see through: a reading to take as often as
 * the picture moves, each line's ink at its own opacity over the mean of the pixels under it.
 * Under the words, not the element's box: averaged over that, a name read 4.57:1 where its letters
 * stood on 3.74 (2026-12-19).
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
 * The Elevate card on its picture (Shivanshu, 2026-12-15), at rest and, with a mouse, through its
 * ground's turns (2026-12-19), which come round every 234s on /packages: the readings span that.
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
 * Notes every piece an animation brings in that is faint once it should be all but there: WebKit
 * drew some first frames as their last (checklist 221, 2026-12-21). Call before the page loads.
 * On the page's own timeline, so a slow machine sees fewer blinks, never a false one.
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
