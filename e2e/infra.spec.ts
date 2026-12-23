import { CARD_BLUR_OFF_CSS, expect, test, type Page } from "./fixtures";
import type { Request } from "@playwright/test";

// next.config.ts drops two headers when PLAYWRIGHT is set (WebKit on plain-HTTP
// loopback aborts every asset under them); these pin the difference to exactly those.

test.describe("the e2e server", () => {
  test("serves HSTS with max-age=0, so WebKit does not upgrade loopback to https", async ({
    request,
  }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    expect(res.headers()["strict-transport-security"]).toBe("max-age=0");
  });

  test("omits upgrade-insecure-requests from the CSP and keeps every other directive", async ({
    request,
  }) => {
    const csp = (await request.get("/")).headers()["content-security-policy"] ?? "";
    expect(csp).not.toContain("upgrade-insecure-requests");
    for (const directive of [
      "default-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]) {
      expect(csp).toContain(directive);
    }
  });

  test("sends the rest of the production header set unchanged", async ({ request }) => {
    const headers = (await request.get("/")).headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("the image optimizer answers a browser that accepts AVIF with WebP", async ({ request }) => {
    // AVIF is off on purpose (next.config.ts): its encode hung on CI.
    const res = await request.get("/_next/image?url=%2Fhero%2Fprocess%2F1.2.jpg&w=640&q=75", {
      headers: { accept: "image/avif,image/webp,*/*" },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/webp");
  });

  test("hydrates, which the loopback address exists to guarantee", async ({ page }) => {
    // Upgraded to https, the islands would be dead; data-consent-ready marks hydration.
    await page.goto("/");
    await expect(page.locator("html[data-consent-ready]")).toBeAttached();
  });

  // On CI the image optimizer once stopped answering one cache key for the rest of the
  // run, seen only as three unrelated networkidle timeouts. A hung image fails here.
  test("every image the homepage requests is answered", async ({ page }) => {
    // Request objects, not URLs: the same image can be asked for twice.
    const pending = new Set<Request>();
    const failed: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "image") pending.add(request);
    });
    page.on("requestfinished", (request) => pending.delete(request));
    page.on("requestfailed", (request) => {
      if (pending.delete(request)) failed.push(`${request.url()}: ${request.failure()?.errorText}`);
    });
    await page.goto("/");
    await expect(page.locator("html[data-consent-ready]")).toBeAttached();
    const stuck = await expect
      .poll(() => [...pending].map((request) => request.url()), { timeout: 15_000 })
      .toEqual([])
      .then(
        () => [],
        () => [...pending].map((request) => request.url()),
      );
    // What the visitor sees decides it: CI's Linux Chromium sometimes never reports a
    // lazy image's request finished (the server answers in 13-65ms). An <img> loaded
    // with real pixels is recorded, not failed; stuck AND not loaded is the failure.
    const loaded = await page.evaluate(
      (urls) =>
        urls.filter((url) =>
          Array.from(document.images).some(
            (img) => img.currentSrc === url && img.complete && img.naturalWidth > 0,
          ),
        ),
      stuck,
    );
    for (const url of loaded) {
      test.info().annotations.push({
        type: "request event missing",
        description: `${url}: the image loaded and has pixels, but the browser never reported its request finished`,
      });
    }
    // Still open here is a lazy image far below the fold that CI's Linux Chromium
    // started and parked (2026-09-26, served in 14ms). A visitor notices only whether
    // it appears once reached: each is scrolled into view and must have real pixels.
    const stillOpen = stuck.filter((url) => !loaded.includes(url));
    const loadedOnArrival: string[] = [];
    for (const url of stillOpen) {
      const source = encodeURIComponent(new URL(url).searchParams.get("url") ?? url);
      const img = page.locator(`img[srcset*="${source}"]`).first();
      if ((await img.count()) === 0) continue;
      await img.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const arrived = await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), {
          timeout: 10_000,
        })
        .toBe(true)
        .then(
          () => true,
          () => false,
        );
      if (arrived) {
        loadedOnArrival.push(url);
        test.info().annotations.push({
          type: "lazy image parked until reached",
          description: `${url}: its request stalled while it was off screen, and it loaded with pixels once scrolled into view`,
        });
      }
    }
    const unanswered = stillOpen.filter((url) => !loadedOnArrival.includes(url));
    // When one hangs, the report says which side holds it: the server asked directly,
    // and the page's own record, the <img> by source file (its srcset width may have
    // changed) and whether a resource timing entry exists.
    const pageSide = await page.evaluate(
      (urls) =>
        urls.map((url) => {
          const source = new URL(url).searchParams.get("url") ?? url;
          const imgs = Array.from(document.images)
            .filter((img) =>
              (img.getAttribute("srcset") ?? img.src).includes(encodeURIComponent(source)),
            )
            .map((img) => {
              const rect = img.getBoundingClientRect();
              return `img{currentSrc=${img.currentSrc.slice(-60)} complete=${img.complete} naturalWidth=${img.naturalWidth} loading=${img.loading} rect=${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)}x${Math.round(rect.height)}}`;
            });
          const timing = performance.getEntriesByName(url).length;
          return `timing entries=${timing}; ${imgs.join(" ") || "no <img> references it"}`;
        }),
      unanswered,
    );
    // Asked twice, as the optimizer keys its cache on the format negotiated: on
    // 2026-09-26 */* got a JPEG in 81ms while the browser waited on another entry.
    const probe = async (url: string, accept: string) => {
      const started = Date.now();
      const verdict = await page.request.get(url, { timeout: 10_000, headers: { accept } }).then(
        (response) => `server answered ${response.status()} ${response.headers()["content-type"]}`,
        (error: Error) => `server did not answer: ${error.message.split("\n")[0]}`,
      );
      return `${verdict} after ${Date.now() - started}ms`;
    };
    const probes = await Promise.all(
      unanswered.map(async (url, index) => {
        const asBrowser = await probe(url, "image/avif,image/webp,*/*");
        const asAny = await probe(url, "*/*");
        return `${url}: as the browser asks, ${asBrowser}; with */*, ${asAny}; ${pageSide[index]}`;
      }),
    );
    expect(probes, "images the browser requested and never got").toEqual([]);
    expect(failed).toEqual([]);
  });
});

// Runs only in the forced-colors project (playwright.config.ts): the mode is live.
test.describe("forced colours @forced-colors", () => {
  test("the page sees forced colours and still renders its heading and primary action", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page.locator("header").getByRole("link", { name: "Book a site visit" }),
    ).toBeVisible();
  });
});

// Runs only in the zoom-200 project: a 1440px laptop at 200% zoom.
test.describe("200% zoom @zoom", () => {
  for (const route of ["/contact", "/privacy", "/terms", "/faq", "/packages"]) {
    test(`${route} fits the width at 200% zoom`, async ({ page }) => {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${route} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
    });
  }
});

// The hero-canvas default lives in e2e/fixtures.ts, pinned both ways so it cannot rot
// into "always off". The canvas is the glass (2026-11-14), which Save-Data keeps off.
test.describe("the hero's canvas in e2e", () => {
  test("is off by default: the page reports Save-Data and the glass draws nothing", async ({
    page,
  }) => {
    await page.goto("/");
    expect(
      await page.evaluate(
        () =>
          (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
      ),
    ).toBe(true);
    // The gate starts the import at hydration: hydrated, then far longer, never ready.
    await expect(page.locator("html[data-consent-ready]")).toBeAttached();
    await page.waitForTimeout(2_000);
    await expect(page.locator("[data-hero][data-ready]")).toHaveCount(0);
  });

  test.describe("when a spec opts in", () => {
    test.use({ heroCanvas: true });

    // Drawn where the browser has WebGL2.
    test("draws the glass", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html[data-consent-ready]")).toBeAttached();
      await page.waitForTimeout(2_000);
      await expect(page.locator("[data-hero] canvas")).toHaveCount(1);
      const webgl = await page.evaluate(
        () => document.createElement("canvas").getContext("webgl2") !== null,
      );
      await expect(page.locator("[data-hero][data-ready]")).toHaveCount(webgl ? 1 : 0);
    });
  });
});

// The card-blur default lives in e2e/fixtures.ts, pinned both ways.
test.describe("the hero cards' blur in e2e", () => {
  const holds = (page: Page) => page.locator("style[data-e2e-card-blur-off]");

  test("is off in WebKit and on in Chromium, and only the cards' is", async ({
    page,
    browserName,
  }) => {
    await page.goto("/");
    await expect(holds(page)).toHaveCount(browserName === "webkit" ? 1 : 0);
    expect(CARD_BLUR_OFF_CSS).toMatch(/^\[data-hero-strip\] \*::before \{[^}]*\}$/);
    if (browserName === "webkit") {
      // textContent: a <style> has no innerText, which toHaveText reads.
      expect(await holds(page).evaluate((el) => el.textContent)).toBe(CARD_BLUR_OFF_CSS);
    }
  });

  test.describe("when a spec opts in", () => {
    test.use({ cardBlur: true });

    test("ships no hold in any browser", async ({ page }) => {
      // Not loaded: in WebKit on the Linux runner the page would never paint.
      await page.route("**/*", (route) => route.fulfill({ body: "<html><body></body></html>" }));
      await page.goto("/");
      await expect(holds(page)).toHaveCount(0);
    });
  });
});

// The opening's default lives in e2e/fixtures.ts, pinned both ways.
test.describe("the homepage opening in e2e", () => {
  test("is off: data-intro never survives to the page", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-hero]")).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");
    const playing = await page.evaluate(() =>
      document
        .getAnimations()
        .map((a) => (a as CSSAnimation).animationName)
        .filter((name) => /hero-in|hero-word|hero-arrive|nav-in|bar-in/.test(name ?? "")),
    );
    expect(playing).toEqual([]);
  });

  test.describe("when a spec opts in", () => {
    test.use({ intro: true });

    test("the boot script's attribute stays", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-intro", "");
    });
  });
});

// The page fade's default lives in e2e/fixtures.ts, pinned both ways.
test.describe("the page fade in e2e", () => {
  const go = async (page: Page) => {
    await page.goto("/about");
    await expect(page.locator("html[data-consent-ready]")).toBeAttached();
    await page.locator('main a[href="/faq"]').first().click();
    await expect(page).toHaveURL("/faq");
  };

  test("is off: the router's mark never survives to the new page", async ({ page }) => {
    await go(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-page-fade");
    for (const part of await page.locator("main > *").all()) {
      expect(await part.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    }
  });

  test.describe("when a spec opts in", () => {
    test.use({ pageFade: true });

    test("the router's mark stays", async ({ page }) => {
      await go(page);
      await expect(page.locator("html")).toHaveAttribute("data-page-fade", "");
    });
  });
});
