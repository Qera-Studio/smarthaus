import { createHash } from "node:crypto";

import {
  SPLASH_GRACE_MS,
  SPLASH_HOLD_MS,
  SPLASH_MAX_MS,
  SPLASH_SEEN_KEY,
} from "../src/lib/splash-boot";
import { expect, test, type Page } from "./fixtures";

/**
 * The loading splash, on the first full load in a tab (src/lib/splash-boot.ts).
 *
 * Every other spec starts with the splash marked as seen (e2e/fixtures.ts);
 * this one opts back in, so each test here is a visitor's first load.
 *
 * What a loader is for, held here in a real browser: it covers the page until
 * the page is ready on this device, and no longer; it shows itself only when
 * that takes a while, and it never holds the page past its cap.
 */
test.use({ splash: true });

const html = (page: Page) => page.locator("html");
const splash = (page: Page) => page.locator("#splash");

// The cap, plus the fade, plus room for a loaded runner.
const GONE_WITHIN = SPLASH_MAX_MS + 2000;

type Leave = {
  /** ms since navigation started. */
  at: number;
  /** When the boot script put it up, which is when its cap starts. */
  showAt: number | null;
  state: string;
  busy: boolean;
  busyAt: number | null;
  fonts: string;
  hydrated: boolean;
  /** The pictures on screen as it left that had not loaded; null until known. */
  pending: string[] | null;
};

/**
 * Records, from before the page's own script, the moment the splash leaves
 * (`data-splash` going from `show` to anything) and what was ready then.
 */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __leave?: Leave; __busyAt?: number; __showAt?: number };
    new MutationObserver((_, observer) => {
      const d = document.documentElement;
      if (d.dataset.splash === "show" && w.__showAt === undefined) {
        w.__showAt = performance.now();
      }
      if (d.hasAttribute("data-splash-busy") && w.__busyAt === undefined) {
        w.__busyAt = performance.now();
      }
      const state = d.dataset.splash;
      if (!state || state === "show") return;
      observer.disconnect();
      const images = [...document.images];
      const loaded = images.map((img) => img.complete);
      const leave: Leave = {
        at: performance.now(),
        showAt: w.__showAt ?? null,
        state,
        busy: d.hasAttribute("data-splash-busy"),
        busyAt: w.__busyAt ?? null,
        fonts: document.fonts.status,
        hydrated: d.hasAttribute("data-hydrated"),
        pending: null,
      };
      w.__leave = leave;
      // Which pictures were on screen, by the same measure the script uses.
      const io = new IntersectionObserver((entries) => {
        io.disconnect();
        leave.pending = entries
          .filter((e) => e.isIntersecting && !loaded[images.indexOf(e.target as HTMLImageElement)])
          .map((e) => (e.target as HTMLImageElement).currentSrc);
      });
      images.forEach((img) => io.observe(img));
      if (!images.length) leave.pending = [];
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-splash", "data-splash-busy"],
    });
  });
}

async function left(page: Page): Promise<Leave> {
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __leave?: Leave }).__leave?.pending), {
      timeout: GONE_WITHIN,
    })
    .not.toBeUndefined();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __leave: Leave }).__leave.pending))
    .not.toBeNull();
  return page.evaluate(() => (window as unknown as { __leave: Leave }).__leave);
}

test("covers the page from the first paint on a first load, then gets out of the way", async ({
  page,
}) => {
  // Every frame while it says `show`, from before the page's own script: was
  // the splash there, covering the screen? A fast load is over before a test
  // could look, so the page records it itself.
  await page.addInitScript(() => {
    const w = window as unknown as { __frames?: { covered: number; bare: number } };
    const frames = (w.__frames = { covered: 0, bare: 0 });
    const look = () => {
      const state = document.documentElement.dataset.splash;
      if (state && state !== "show") return;
      const el = document.getElementById("splash");
      if (state && el) {
        const r = el.getBoundingClientRect();
        const covers =
          getComputedStyle(el).display !== "none" &&
          r.width >= innerWidth &&
          r.height >= innerHeight;
        frames[covers ? "covered" : "bare"] += 1;
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto("/");
  await expect(html(page)).toHaveAttribute("data-splash", "done", { timeout: GONE_WITHIN });
  const frames = await page.evaluate(
    () => (window as unknown as { __frames: { covered: number; bare: number } }).__frames,
  );
  expect(frames.bare, "frames the page showed through while it said show").toBe(0);
  expect(frames.covered, "frames it covered").toBeGreaterThan(0);

  await expect(splash(page)).toBeHidden();
  // Nothing left over the page: the hero's call to action takes the click.
  await page.getByRole("link", { name: "Book a site visit" }).first().click({ trial: true });
});

for (const path of ["/", "/solutions/cameras", "/ar"]) {
  test(`leaves ${path} only once it is ready on this device, or at the cap`, async ({ page }) => {
    await watch(page);
    await page.goto(path);
    const leave = await left(page);
    if (leave.at < SPLASH_MAX_MS) {
      expect(leave.fonts).toBe("loaded");
      expect(leave.hydrated).toBe(true);
      expect(leave.pending).toEqual([]);
    }
    // Seen, it fades; unseen, it simply gives way.
    expect(leave.state).toBe(leave.busy ? "leaving" : "done");
    if (leave.busy) expect(leave.at - leave.busyAt!).toBeGreaterThanOrEqual(SPLASH_HOLD_MS - 20);
  });
}

test.describe("on a slow load", () => {
  // The fonts held back, as a slow connection holds them: the page is not
  // ready until they land.
  const HELD_MS = 2500;
  test.beforeEach(async ({ page }) => {
    await page.route("**/*.woff2", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, HELD_MS));
      await route.continue().catch(() => {});
    });
  });

  test("shows the loader after its grace, counts the checks, and leaves when they are in", async ({
    page,
  }) => {
    await watch(page);
    await page.goto("/contact", { waitUntil: "commit" });
    await expect(html(page)).toHaveAttribute("data-splash-busy", "");
    // The mark and the count come in, and the count is partway, not a clock
    // that has run out.
    await expect(page.locator("#splash-pct").locator("..")).toHaveCSS("opacity", "1");
    await expect
      .poll(async () => Number(await page.locator("#splash-pct").textContent()))
      .toBeGreaterThan(0);
    expect(Number(await page.locator("#splash-pct").textContent())).toBeLessThan(100);

    const leave = await left(page);
    expect(leave.busyAt).toBeGreaterThanOrEqual(SPLASH_GRACE_MS);
    expect(leave.state).toBe("leaving");
    expect(leave.fonts).toBe("loaded");
    expect(leave.hydrated).toBe(true);
    expect(leave.at).toBeGreaterThanOrEqual(HELD_MS);
    await expect(html(page)).toHaveAttribute("data-splash", "done");
  });

  test("shows only the ground within its grace", async ({ page }) => {
    await page.goto("/contact", { waitUntil: "commit" });
    await expect(splash(page)).toBeVisible();
    const early = await page.evaluate(() => ({
      busy: document.documentElement.hasAttribute("data-splash-busy"),
      mark: getComputedStyle(document.getElementById("splash-pct")!.parentElement!).opacity,
    }));
    test.skip(early.busy, "the runner took longer than the grace to reach the page");
    expect(early.mark).toBe("0");
    await expect(html(page)).toHaveAttribute("data-splash-busy", "");
    await expect(page.locator("#splash-pct").locator("..")).toHaveCSS("opacity", "1");
  });
});

test("never holds the page past its cap, whatever will not load", async ({ page }) => {
  // Every picture hangs, so the first screen's never decode.
  await page.route(/\.(webp|avif|png|jpe?g)$|\/_next\/image/, () => new Promise(() => {}));
  await watch(page);
  await page.goto("/", { waitUntil: "commit" });
  const leave = await left(page);
  expect(leave.busy).toBe(true);
  expect(leave.state).toBe("leaving");
  // Timed from the boot script, where the cap starts: from navigation start
  // it would also count a loaded runner's wait for the HTML.
  const held = leave.at - leave.showAt!;
  expect(held).toBeGreaterThanOrEqual(SPLASH_MAX_MS);
  expect(held).toBeLessThan(SPLASH_MAX_MS + 1000);
  await expect(html(page)).toHaveAttribute("data-splash", "done");
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("covers the homepage in its dark hero's ground, and any other page in its own", async ({
  page,
}) => {
  const grounds = () =>
    page.evaluate(() => ({
      splash: getComputedStyle(document.getElementById("splash")!).backgroundColor,
      hero: document.querySelector("[data-hero]")
        ? getComputedStyle(document.querySelector("[data-hero]")!, "::before").backgroundColor
        : null,
    }));
  await page.goto("/");
  await expect(html(page)).toHaveAttribute("data-splash-ground", "dark");
  const home = await grounds();
  expect(home.splash).toBe(home.hero);

  const other = await page.context().newPage();
  await other.goto("/contact");
  await expect(other.locator("html")).not.toHaveAttribute("data-splash-ground", /.*/);
  const plain = await other.evaluate(() => ({
    splash: getComputedStyle(document.getElementById("splash")!).backgroundColor,
    page: getComputedStyle(document.documentElement).backgroundColor,
  }));
  expect(plain.splash).toBe(plain.page);
});

test("never shows twice in a tab: not on a reload", async ({ page }) => {
  await page.goto("/");
  await expect(html(page)).toHaveAttribute("data-splash", "done", { timeout: GONE_WITHIN });
  await page.reload({ waitUntil: "commit" });
  await expect(html(page)).toHaveAttribute("data-splash", "skip");
  await expect(splash(page)).toBeHidden();
});

test("never shows twice in a tab: not on a soft navigation", async ({ page }) => {
  await page.goto("/contact");
  await expect(html(page)).toHaveAttribute("data-splash", "done", { timeout: GONE_WITHIN });
  await page.getByRole("contentinfo").getByRole("link", { name: "Pricing" }).first().click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(html(page)).toHaveAttribute("data-splash", "done");
  await expect(splash(page)).toBeHidden();
});

test("shows again in a new tab, which is a new session", async ({ context }) => {
  const first = await context.newPage();
  await first.goto("/");
  await expect(html(first)).toHaveAttribute("data-splash", "done", { timeout: GONE_WITHIN });
  const second = await context.newPage();
  await watch(second);
  await second.goto("/");
  // It went up: it left to its fade or straight to done, never from `skip`.
  expect((await left(second)).state).not.toBe("skip");
  expect(await second.evaluate((key) => sessionStorage.getItem(key), SPLASH_SEEN_KEY)).toBe("1");
});

test("the strict policy's hash is the hash of the splash script the page serves", async ({
  page,
}) => {
  const response = await page.goto("/");
  const policy = response!.headers()["content-security-policy-report-only"]!;
  const script = await page
    .locator("head script:not([src])")
    .evaluateAll((els) =>
      els.map((el) => el.textContent ?? "").find((t) => t.includes("data-splash"))!,
    );
  const digest = createHash("sha256").update(script).digest("base64");
  expect(policy).toContain(`'sha256-${digest}'`);
  expect(response!.headers()["content-security-policy"]).not.toContain("'sha256-");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("still covers the page until it is ready, and leaves", async ({ page }) => {
    await watch(page);
    await page.goto("/");
    const leave = await left(page);
    expect(leave.state).not.toBe("skip");
    if (leave.at < SPLASH_MAX_MS) expect(leave.hydrated).toBe(true);
    await expect(html(page)).toHaveAttribute("data-splash", "done");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("never covers the page, since nothing could take it down", async ({ page }) => {
    await page.goto("/");
    await expect(html(page)).not.toHaveAttribute("data-splash", /.*/);
    await expect(splash(page)).toBeHidden();
  });
});

test("sits above the cookie banner, the nav and back to top", async ({ page }) => {
  // Compared by layer rather than by what is on top at one instant: the
  // splash's z-index does not depend on its state, so the answer does not
  // depend on catching it up, which a fast load never lets a test do. Waited
  // for the fixed layers to arrive: early in a long page the banner and back
  // to top are not in the document yet (Desktop Chrome on CI, PR #65).
  await page.goto("/", { waitUntil: "commit" });
  const layers = () =>
    page.evaluate(() => {
      const z = (el: Element | null) => Number(el ? getComputedStyle(el).zIndex : NaN);
      const fixed = [...document.querySelectorAll("body *")].filter(
        (el) => el.id !== "splash" && getComputedStyle(el).position === "fixed",
      );
      return {
        splash: z(document.getElementById("splash")),
        others: fixed.map(z).filter(Number.isFinite),
      };
    });
  await expect.poll(async () => (await layers()).others.length).toBeGreaterThan(0);
  const { splash, others } = await layers();
  others.forEach((other) => expect(splash).toBeGreaterThan(other));
});
