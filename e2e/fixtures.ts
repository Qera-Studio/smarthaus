import { createHash } from "node:crypto";
import { test as base, type Page } from "@playwright/test";

import { SPLASH_SEEN_KEY } from "../src/lib/splash-boot";
import { expected, file, ownPreloads, said } from "./console";

export { expect, devices, type Locator, type Page } from "@playwright/test";

/**
 * Every spec imports `test` from here, never from @playwright/test (eslint.config.mjs and
 * scripts/__tests__/e2e-fixtures.test.ts enforce it).
 *
 * ## The hero's canvas is off unless a spec asks for it
 *
 * Headless browsers draw WebGL in software: the villa hero before the glass blocked the main
 * thread up to 3s under load and stalled back-to-top's scroll (2026-09-26). So every page reports
 * Save-Data, the product's own gate, which nothing else reads (checked 2026-12-12); a spec opts
 * back in with test.use({ heroCanvas: true }), and infra.spec.ts pins both halves. The known gap:
 * e2e does not measure the canvas on a slow machine. Contexts a test creates itself miss this.
 */
type Options = {
  consoleAllow: readonly RegExp[];
  heroCanvas: boolean;
  cardBlur: boolean;
  intro: boolean;
  reveal: boolean;
  pageFade: boolean;
  splash: boolean;
  clientAddress: string | undefined;
};

/*
 * ## In WebKit the hero cards are not blurred unless a spec asks for it
 *
 * With the cards' backdrop blurs on the page, WebKit on the GPU-less Linux runner never draws a
 * frame, so Playwright's stable-box wait never ends: 29 iPhone 17 tests timed out on `/` (PR #65,
 * 2026-11-01; draft PR #66 measured 0 frames as shipped, 63 a second without the blur). Decided
 * 2026-11-01: off in WebKit only, by an unlayered stylesheet; Chromium keeps it. A spec opts back
 * in with test.use({ cardBlur: true }), which stalls on that runner. The cost: no e2e run checks
 * the card blur in WebKit.
 */
/**
 * For a page, or a context a test creates itself, which the fixture never sees. Before first
 * paint: the stall begins with the first frame, so DOMContentLoaded is too late (measured).
 */
export async function takeCardBlurOff(target: Pick<Page, "addInitScript">) {
  await target.addInitScript((css) => {
    const add = () => {
      const style = document.createElement("style");
      style.dataset.e2eCardBlurOff = "";
      style.textContent = css;
      (document.head ?? document.documentElement).append(style);
    };
    if (document.documentElement) add();
    else
      new MutationObserver((_, observer) => {
        if (!document.documentElement) return;
        observer.disconnect();
        add();
      }).observe(document, { childList: true });
  }, CARD_BLUR_OFF_CSS);
}

export const CARD_BLUR_OFF_CSS =
  "[data-hero-strip] *::before { -webkit-backdrop-filter: none; backdrop-filter: none; }";

/*
 * ## The homepage opening is off unless a spec asks for it
 *
 * data-intro fades the homepage in over about 1.75s: axe reads half-faded text as a contrast
 * failure, and every click would wait it out. Taken off before anything paints, it is the page a
 * soft navigation back shows. e2e/intro.spec.ts opts back in with test.use({ intro: true }); no
 * other spec sees the page while it arrives.
 */
export async function takeIntroOff(target: Pick<Page, "addInitScript">) {
  await target.addInitScript(() => {
    new MutationObserver(() => {
      document.documentElement?.removeAttribute("data-intro");
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-intro"],
    });
  });
}

/**
 * ## The scroll reveal is off unless a spec asks for it
 *
 * For the opening's reason, and a spec reading a section would race its arrival.
 * e2e/scroll-reveal.spec.ts opts back in with test.use({ reveal: true }).
 */
export async function takeRevealOff(target: Pick<Page, "addInitScript">) {
  await target.addInitScript(() => {
    new MutationObserver((records) => {
      for (const { target: el } of records) {
        if ((el as Element).getAttribute("data-reveal")) {
          (el as Element).setAttribute("data-reveal", "");
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-reveal"] });
  });
}

/**
 * ## The page fade is off unless a spec asks for it
 *
 * For the opening's reason: a new page is half faded for 900ms after a click.
 * e2e/page-fade.spec.ts opts back in with test.use({ pageFade: true }).
 */
export async function takePageFadeOff(target: Pick<Page, "addInitScript">) {
  await target.addInitScript(() => {
    new MutationObserver(() => {
      document.documentElement?.removeAttribute("data-page-fade");
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-page-fade"],
    });
  });
}

/*
 * ## The splash is seen unless a spec asks for it
 *
 * Every test is a first load in its tab, which the splash covers for up to 5s, so each page starts
 * with it marked as seen through the product's own key. e2e/splash.spec.ts opts back in with
 * test.use({ splash: true }).
 */

/**
 * ## Every test is its own visitor
 *
 * Sends are rate-limited per client address (src/lib/rate-limit.ts), and on loopback the suite
 * would share one bucket of five: each test presents its own x-forwarded-for, from the test, its
 * retry and its repeat. A spec testing the limit pins one with test.use({ clientAddress: "…" }).
 * Read only without cf-connecting-ip, which Cloudflare sets (docs/runbooks/rate-limit.md).
 */
export function addressFor(seed: string): string {
  const [a, b, c] = createHash("sha256").update(seed).digest();
  // 10.0.0.0/8, never 10.x.x.0 or .255, so it always reads as one host.
  return `10.${a}.${b}.${(c! % 254) + 1}`;
}

export const test = base.extend<
  Options & {
    heroCanvasGate: void;
    consoleGate: void;
    cardBlurGate: void;
    introGate: void;
    revealGate: void;
    pageFadeGate: void;
    clientGate: void;
    splashGate: void;
  }
>({
  consoleAllow: [[], { option: true }],
  consoleGate: [
    async ({ page, browserName, consoleAllow }, use) => {
      const heard: string[] = [];
      // A document that answered an error status logs its own load failure.
      // The test that went there asserts the status itself.
      const documents = new Set<string>();
      // What the page's own server HTML preloads, replaced on each full load.
      let own = new Set<string>();
      page.on("response", (response) => {
        if (response.request().isNavigationRequest() && response.status() >= 400) {
          documents.add(response.url());
        }
        if (
          response.request().isNavigationRequest() &&
          response.frame() === page.mainFrame() &&
          // A redirect has no body; the document it leads to answers next.
          !(response.status() >= 300 && response.status() < 400)
        ) {
          response.text().then(
            (html) => (own = ownPreloads(html)),
            () => (own = new Set()),
          );
        }
      });
      // What the page fetched more than once since its last full load, heard
      // in WebKit alone: the font entry in console.ts is WebKit's.
      let seen = new Set<string>();
      let twice = new Set<string>();
      if (browserName === "webkit") {
        page.on("request", (request) => {
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
            seen = new Set();
            twice = new Set();
          } else {
            const path = file(request.url());
            if (seen.has(path)) twice.add(path);
            seen.add(path);
          }
        });
      }
      page.on("console", (message) => {
        const line = { text: message.text(), url: message.location().url };
        if (!expected(line, documents, consoleAllow, own, twice)) {
          heard.push(`${message.type()}: ${said(line)}`);
        }
      });
      page.on("pageerror", (error) => {
        if (!expected({ text: error.message, url: "" }, documents, consoleAllow, own, twice)) {
          heard.push(`pageerror: ${error.message}`);
        }
      });
      await use();
      if (heard.length > 0) {
        throw new Error(`the console was not clean:\n${heard.join("\n")}`);
      }
    },
    { auto: true },
  ],
  cardBlur: [false, { option: true }],
  cardBlurGate: [
    async ({ page, browserName, cardBlur }, use) => {
      if (browserName === "webkit" && !cardBlur) await takeCardBlurOff(page);
      await use();
    },
    { auto: true },
  ],
  intro: [false, { option: true }],
  introGate: [
    async ({ page, intro }, use) => {
      if (!intro) await takeIntroOff(page);
      await use();
    },
    { auto: true },
  ],
  reveal: [false, { option: true }],
  revealGate: [
    async ({ page, reveal }, use) => {
      if (!reveal) await takeRevealOff(page);
      await use();
    },
    { auto: true },
  ],
  pageFade: [false, { option: true }],
  pageFadeGate: [
    async ({ page, pageFade }, use) => {
      if (!pageFade) await takePageFadeOff(page);
      await use();
    },
    { auto: true },
  ],
  splash: [false, { option: true }],
  splashGate: [
    async ({ page, splash }, use) => {
      if (!splash) {
        await page.addInitScript((key) => {
          try {
            window.sessionStorage.setItem(key, "1");
          } catch {
            // Storage blocked: the product shows no splash either.
          }
        }, SPLASH_SEEN_KEY);
      }
      await use();
    },
    { auto: true },
  ],
  clientAddress: [undefined, { option: true }],
  clientGate: [
    async ({ context, clientAddress }, use, testInfo) => {
      const address =
        clientAddress ??
        addressFor(`${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`);
      await context.setExtraHTTPHeaders({ "x-forwarded-for": address });
      await use();
    },
    { auto: true },
  ],
  heroCanvas: [false, { option: true }],
  heroCanvasGate: [
    async ({ page, heroCanvas }, use) => {
      if (!heroCanvas) {
        await page.addInitScript(() => {
          const connection = (navigator as Navigator & { connection?: object }).connection ?? {};
          Object.defineProperty(navigator, "connection", {
            configurable: true,
            value: { ...connection, saveData: true },
          });
        });
      }
      await use();
    },
    { auto: true },
  ],
});
