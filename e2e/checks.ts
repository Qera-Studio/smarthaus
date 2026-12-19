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
 */
export async function expectAccessible(page: Page, options: { include?: string } = {}) {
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
          () =>
            document
              .getAnimations()
              .filter(
                (a) =>
                  a.playState === "running" &&
                  (a instanceof CSSTransition ||
                    (a instanceof CSSAnimation &&
                      a.timeline instanceof DocumentTimeline &&
                      Number.isFinite(Number(a.effect?.getComputedTiming().endTime)))),
              ).length,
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
