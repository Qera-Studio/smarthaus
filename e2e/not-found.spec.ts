import { test, expect, devices, type Page } from "./fixtures";
import { expectAccessible } from "./checks";
import { MAX_STEPS, STEP_MS } from "../src/components/ParticleText/physics";

// Any unrouted path renders not-found, so this doubles as a routing check.
const MISSING = "/this-page-does-not-exist";

test.describe("404", () => {
  test("returns 404 and renders the heading", async ({ page }) => {
    const response = await page.goto(MISSING);
    // The status matters as much as the page: a soft 404 that returns 200 tells
    // crawlers the URL is real.
    expect(response?.status()).toBe(404);

    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText("404");
  });

  test("is marked noindex", async ({ page }) => {
    await page.goto(MISSING);
    // Next.js emits this tag itself for not-found, so the page must not also
    // declare one — two robots tags is what this originally caught.
    const robots = page.locator('head meta[name="robots"]');
    await expect(robots).toHaveCount(1);
    await expect(robots).toHaveAttribute("content", /noindex/);
  });

  test("passes axe accessibility checks", async ({ page }) => {
    await page.goto(MISSING);
    await expectAccessible(page);
  });

  test("the home link works", async ({ page }) => {
    await page.goto(MISSING);
    const cta = page.getByRole("link", { name: "Back to home" });

    // The href, not a click-through: `href="/"` is what a no-JS visitor follows. A
    // click-through hung on iPhone 14 only under the Playwright runner, a harness
    // artifact (verified four ways), not a defect.
    await expect(cta).toHaveAttribute("href", "/");
    await expect(cta).toBeVisible();
    await expect(cta).toBeEnabled();
  });

  test("the heading stays in the accessibility tree while the canvas draws", async ({ page }) => {
    await page.goto(MISSING);

    // The text fades to opacity 0 under the aria-hidden canvas but must stay
    // announceable: display:none or visibility:hidden would fail a screen reader.
    const canvas = page.locator("canvas");
    // Drawn on every device unless motion is reduced (ParticleText.tsx).
    await expect(canvas).toHaveCount(1);

    await expect(page.locator("h1")).toHaveCSS("opacity", "0");
    // toBeVisible() is false at opacity 0, so assert the a11y tree directly.
    await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeAttached();
  });
});

// An unsized canvas is 300 by 150, and this one lifts the reset's max-inline-size to
// bleed past its stage: until measured it hung 300px wide and a 320px page scrolled
// sideways (CI's reflow test, 1 load in 20, before 2026-12-12).
test("the particle canvas takes no room until the component sizes it", async ({ page }) => {
  await page.goto(MISSING);
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  const unsized = await canvas.evaluate((live) => {
    const fresh = document.createElement("canvas");
    fresh.className = live.className;
    live.parentElement!.append(fresh);
    const { width, height } = fresh.getBoundingClientRect();
    fresh.remove();
    return { width, height };
  });
  expect(unsized).toEqual({ width: 0, height: 0 });
});

test.describe("404 particle physics", () => {
  // A hovering mouse that stays where it was put: desktop only, skipped by name since
  // touch mounts the canvas too and the exclusion zone was never tuned for a phone.
  test.use({ viewport: { width: 1440, height: 900 } });
  // Chromium says a canvas made for reading would be faster; only the tests read it.
  test.use({
    consoleAllow: [/Multiple readback operations using getImageData are faster with/],
  });

  test.beforeEach(({ isMobile }) => {
    if (isMobile) test.skip();
  });

  /** Opaque pixels currently painted on the canvas. */
  const painted = (page: Page) =>
    page.evaluate(() => {
      const c = document.querySelector("canvas") as HTMLCanvasElement | null;
      if (!c) return -1;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
      return n;
    });

  test("the field keeps drifting when nothing is touching it", async ({ page }) => {
    await page.goto(MISSING);
    await page.waitForTimeout(2000);
    await expect(page.locator("canvas")).toHaveCount(1);

    // Cursor never enters, and the field must still drift. Once the INVERSE: a
    // REST_EPSILON clamp pinned every particle and a spread under 20 passed at 0.
    const samples: number[] = [];
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(450);
      samples.push(await painted(page));
    }
    const spread = Math.max(...samples) - Math.min(...samples);
    expect(spread).toBeGreaterThan(20);

    // But a breath, not a shuffle: the glyphs stay legible.
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(spread).toBeLessThan(mean * 0.1);
  });

  test("momentum decays after the cursor stops", async ({ page }) => {
    await page.goto(MISSING);
    await page.waitForTimeout(2000);
    await expect(page.locator("canvas")).toHaveCount(1);

    /** Vertical spread of painted pixels — grows as particles leave the glyph. */
    const spread = () =>
      page.evaluate(() => {
        const c = document.querySelector("canvas") as HTMLCanvasElement;
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let min = Infinity;
        let max = -1;
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x += 2) {
            if (d[(y * c.width + x) * 4 + 3]! > 0) {
              if (y < min) min = y;
              if (y > max) max = y;
              break;
            }
          }
        }
        return max - min;
      });

    // Throw the field open, then stop dead and let it recover.
    await page.mouse.move(520, 450);
    await page.mouse.move(1000, 455, { steps: 4 });
    const justAfter = await spread();

    await page.mouse.move(1350, 860, { steps: 5 });
    await page.waitForTimeout(2500);
    const recovered = await spread();

    // The bloom collapses back toward the glyph, nothing stranded where the cursor left.
    expect(recovered).toBeLessThanOrEqual(justAfter);
  });

  test("no particle enters the exclusion zone around the cursor", async ({ page }) => {
    await page.goto(MISSING);
    await page.waitForTimeout(1200);
    await expect(page.locator("canvas")).toHaveCount(1);

    // Inside a solid stroke, not the hollow of the "0", which measured the stroke's
    // edge, not the cavity: readings looked random (2.4px to 33px).
    const CX = 536;
    const CY = 453;
    await page.mouse.move(CX, CY, { steps: 12 });
    await page.waitForTimeout(1800);

    const nearestCssPx = await page.evaluate(
      ([cx, cy]) => {
        const c = document.querySelector("canvas") as HTMLCanvasElement;
        const box = c.getBoundingClientRect();
        const dpr = c.width / box.width;
        const lx = (cx! - box.left) * dpr;
        const ly = (cy! - box.top) * dpr;
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let best = Infinity;
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) {
            // Half alpha: an anti-aliased disc's feather would understate the gap.
            if (d[(y * c.width + x) * 4 + 3]! >= 128) {
              const dd = Math.hypot(x - lx, y - ly);
              if (dd < best) best = dd;
            }
          }
        }
        return best / dpr;
      },
      [CX, CY],
    );

    // CLEAR_RADIUS (the 8px dot + 4px) plus each particle's radius, clamped after
    // integration. The lower bound is the point: a 4px bubble once measured 4.01px
    // while particles buried the 8px dot. At or below the dot is a regression.
    expect(nearestCssPx).toBeGreaterThan(9);
    // And the cavity must stay proportionate to the cursor, not a wide soft
    // dent: before STATIC_PUSH was zeroed this measured up to 33px.
    expect(nearestCssPx).toBeLessThan(22);
  });
});

// On the config's touch projects, by isMobile: `devices[...]` carries
// `defaultBrowserType`, which Playwright refuses inside a describe.
test.describe("404 particle physics on touch", () => {
  // These read the canvas back too, and Chromium says the same of it.
  test.use({
    consoleAllow: [/Multiple readback operations using getImageData are faster with/],
  });
  /** Centre of mass of the painted pixels — moves when the field deforms. */
  const centroid = (page: Page) =>
    page.evaluate(() => {
      const c = document.querySelector("canvas") as HTMLCanvasElement;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i]! > 10) {
          const px = (i - 3) / 4;
          n++;
          sx += px % c.width;
          sy += Math.floor(px / c.width);
        }
      }
      return { x: n ? sx / n : 0, y: n ? sy / n : 0 };
    });

  const shift = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  /**
   * The stage's box, where the glyphs are, not the canvas's: that bleeds past it, and a
   * drag across its centre passed under the type (10px against the 66px of a real one).
   */
  const stageBox = (page: Page) =>
    page.locator("canvas").evaluate((c) => {
      const r = (c.parentElement as HTMLElement).getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });

  /** A finger lifted: nothing is hovering, so nothing keeps pushing. */
  const lift = (page: Page) =>
    page.evaluate(() =>
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerType: "touch",
          isPrimary: true,
          bubbles: true,
          pointerId: 1,
        }),
      ),
    );

  /**
   * A finger dragged across the box as PointerEvents on window (page.touchscreen only
   * taps), returning the centroid the frame after it stops. A move at most every 28ms
   * on the physics' own clock, each frame capped at MAX_STEPS steps as the physics is,
   * so on a slow page the finger slows with the field. Round trips, frame counts and
   * the wall clock all outran or crawled on CI (9 to 22px against ~66px, 2026-11-09 and
   * 2026-11-21). Read in the same evaluate: the trip back gave the field time to relax.
   */
  const drag = (
    page: Page,
    box: { x: number; y: number; width: number; height: number },
    opts: { down: boolean },
  ) =>
    page.evaluate(
      ([bx, by, bw, bh, down, maxFrame]) =>
        new Promise<{ x: number; y: number }>((resolve) => {
          const DURATION = 14 * 28;
          const INTERVAL = 28;
          const y = by + bh / 2;
          const mk = (type: string, x: number) =>
            new PointerEvent(type, {
              clientX: x,
              clientY: y,
              pointerType: "touch",
              isPrimary: true,
              bubbles: true,
              pointerId: 1,
            });
          // The centroid helper below, repeated: a function passed to evaluate
          // cannot call another, and the page's CSP rightly refuses eval.
          const centroidNow = () => {
            const c = document.querySelector("canvas") as HTMLCanvasElement;
            const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
            let n = 0;
            let sx = 0;
            let sy = 0;
            for (let i = 3; i < d.length; i += 4) {
              if (d[i]! > 10) {
                const px = (i - 3) / 4;
                n++;
                sx += px % c.width;
                sy += Math.floor(px / c.width);
              }
            }
            return { x: n ? sx / n : 0, y: n ? sy / n : 0 };
          };
          // The physics' clock: each frame's time, capped where it caps it.
          let prev = -1;
          let t = 0;
          let last = -Infinity;
          const tick = (now: number) => {
            if (prev < 0) {
              if (down) window.dispatchEvent(mk("pointerdown", bx + 8));
            } else {
              t += Math.min(now - prev, maxFrame);
            }
            prev = now;
            const k = Math.min(t / DURATION, 1);
            if (t - last >= INTERVAL || k === 1) {
              window.dispatchEvent(mk("pointermove", bx + 8 + (bw - 16) * k));
              last = t;
            }
            if (k < 1) requestAnimationFrame(tick);
            else requestAnimationFrame(() => resolve(centroidNow()));
          };
          requestAnimationFrame(tick);
        }),
      [box.x, box.y, box.width, box.height, opts.down, MAX_STEPS * STEP_MS] as const,
    );

  test("a finger drag deforms the field, and lifting it lets the field recover", async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) test.skip();
    await page.goto(MISSING);
    await page.locator("canvas").waitFor({ state: "attached" });
    await page.waitForTimeout(1200);

    const box = await stageBox(page);
    const atRest = await centroid(page);

    const dragged = await drag(page, box, { down: true });

    // The swipe is the energy source: the field moves, not merely drifts (~66px).
    expect(shift(atRest, dragged)).toBeGreaterThan(25);

    await lift(page);
    await page.waitForTimeout(1800);
    const settled = await centroid(page);

    // Within the idle drift: no dent where a touch's last position was taken as a hover.
    expect(shift(atRest, settled)).toBeLessThan(15);
  });

  test("a hard flick never paints on the canvas edge", async ({ page, isMobile }) => {
    if (!isMobile) test.skip();
    await page.goto(MISSING);
    await page.locator("canvas").waitFor({ state: "attached" });
    await page.waitForTimeout(1200);

    // The bug the bleed fixes: a flicked field was clipped by the bitmap and showed
    // the canvas's rectangle (seen on a phone). Ink on the bitmap's outermost row or
    // column is that clip; the bleed is MAX_OFFSET plus slack, so none can reach it.
    const box = await stageBox(page);
    for (let pass = 0; pass < 3; pass++) {
      await drag(page, { ...box, y: box.y + box.height * (0.2 * pass) }, { down: true });
      await lift(page);
    }

    const edge = await page.evaluate(() => {
      const c = document.querySelector("canvas") as HTMLCanvasElement;
      const { width: w, height: h } = c;
      const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
      const lit = (x: number, y: number) => d[(y * w + x) * 4 + 3]! > 10;
      let top = 0;
      let bottom = 0;
      let left = 0;
      let right = 0;
      for (let x = 0; x < w; x++) {
        if (lit(x, 0)) top++;
        if (lit(x, h - 1)) bottom++;
      }
      for (let y = 0; y < h; y++) {
        if (lit(0, y)) left++;
        if (lit(w - 1, y)) right++;
      }
      return { top, bottom, left, right };
    });

    expect(edge).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });

  test("pointermove with no finger down does not disturb the field", async ({ page, isMobile }) => {
    if (!isMobile) test.skip();
    await page.goto(MISSING);
    await page.locator("canvas").waitFor({ state: "attached" });
    await page.waitForTimeout(1200);

    const box = await stageBox(page);
    const before = await centroid(page);

    // Moves without a pointerdown, as around scrolls: ignored, or the glyphs dent.
    const after = await drag(page, box, { down: false });

    expect(shift(before, after)).toBeLessThan(15);
  });
});

test.describe("404 motion gates", () => {
  test("no canvas and fully visible text under reduced motion", async ({ browser }) => {
    // The reset zeroes CSS durations only; a rAF loop must gate the preference in JS.
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.goto(MISSING);
    await page.waitForTimeout(400);

    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    await page.close();
  });

  test("the canvas mounts on a touch device", async ({ browser }) => {
    // Once the INVERSE, behind a fine pointer: but a finger drag drives the field
    // as a mouse does, only while it is down (covered above).
    const context = await browser.newContext({ ...devices["iPhone 17"] });
    const page = await context.newPage();
    await page.goto(MISSING);
    await page.locator("canvas").waitFor({ state: "attached" });

    await expect(page.locator("canvas")).toHaveCount(1);
    // The real text stays in the accessibility tree, as on a desktop.
    await expect(page.locator("h1")).toHaveCSS("opacity", "0");
    await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeAttached();
    await context.close();
  });

  test("reduced motion still wins on touch", async ({ browser }) => {
    // Relaxing the pointer gate must not relax the motion gate: a hard floor.
    const context = await browser.newContext({
      ...devices["iPhone 17"],
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(MISSING);
    await page.waitForTimeout(400);

    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    await context.close();
  });

  test("the text is server-rendered, with no JS at all", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(MISSING);

    await expect(page.locator("h1")).toHaveText("404");
    await expect(page.locator("canvas")).toHaveCount(0);
    // The CTA is the only way out of a 404 for a no-JS visitor.
    await expect(page.getByRole("link", { name: "Back to home" })).toBeVisible();
    await context.close();
  });
});

test.describe("404 for an address no page answers, in both languages", () => {
  // One page for both (src/app/global-not-found.tsx): built once, before any
  // layout, so nothing tells it which language was asked for. Read here with
  // JavaScript off, because a notFound() thrown under [lang] left an empty
  // error shell (2026-12-04), and an experimental Next flag now prevents it.
  for (const path of [
    MISSING,
    "/ar/this-page-does-not-exist",
    "/solutions/a/b",
    // An unknown solution is one too since 2.1.0: its route takes no slug it
    // was not built with (dynamicParams), so nothing under [lang] throws.
    "/solutions/no-such-solution",
    "/ar/solutions/no-such-solution",
  ]) {
    test(`${path} answers 404 with the whole page in its HTML`, async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);

      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("h1")).toHaveText("404");
      await expect(page.locator('[data-not-found="body"]')).toHaveText([
        "There is no page at this address.",
        "لا توجد صفحة على هذا العنوان.",
      ]);
      await expect(page.locator('[data-not-found="ways"][lang="ar"]')).toHaveAttribute(
        "dir",
        "rtl",
      );
      // The way home and three more, in each language (Shivanshu, 2026-12-20).
      const ways = await page.locator('[data-not-found="ways"]').evaluateAll((both) =>
        both.map((one) =>
          [...one.querySelectorAll("a")].map((a) => [
            // A button's words are in it twice, for the roll.
            (a.querySelector(".visually-hidden") ?? a).textContent,
            a.getAttribute("href"),
          ]),
        ),
      );
      expect(ways).toEqual([
        [
          ["Back to home", "/"],
          ["Packages", "/packages"],
          ["Solutions", "/#hardware"],
          ["Contact", "/contact"],
        ],
        [
          ["العودة إلى الرئيسية", "/ar"],
          ["الباقات", "/ar/packages"],
          ["الحلول", "/ar#hardware"],
          ["تواصل معنا", "/ar/contact"],
        ],
      ]);
      await context.close();
    });
  }

  test("sets its Arabic line in the Arabic face", async ({ page }) => {
    await page.goto("/ar/this-page-does-not-exist");
    await expect(page.locator('[data-not-found="ways"][lang="ar"] p')).toHaveCSS(
      "font-family",
      /Readex/,
    );
  });

  test("passes axe accessibility checks on an Arabic address", async ({ page }) => {
    await page.goto("/ar/this-page-does-not-exist");
    await expectAccessible(page);
  });
});
