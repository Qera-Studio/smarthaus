import { test, expect } from "./fixtures";

/**
 * The Sanity Studio at /studio: its own CSP, no site chrome, no third-party script and
 * no way into search. Nothing waits on Sanity's API, so its outages fail nothing here.
 * Static files since checklist 264 (`pnpm build:studio`, into public/studio), served here
 * by `next start` and on the Worker by its assets; src/__tests__/headers-file.test.ts holds
 * the assets' headers to the ones checked here.
 */
const directives = (policy: string) =>
  Object.fromEntries(
    policy
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name!, values.join(" ")];
      }),
  );

const policyAt = async (request: import("@playwright/test").APIRequestContext, route: string) =>
  directives((await request.get(route)).headers()["content-security-policy"]!);

test.describe("the Studio's CSP", () => {
  for (const route of ["/studio", "/studio/structure"]) {
    test(`${route} may reach Sanity's API over https and wss, and its version check`, async ({
      request,
    }) => {
      const policy = await policyAt(request, route);
      expect(policy["connect-src"]).toBe(
        "'self' https://*.sanity.io wss://*.sanity.io https://sanity-cdn.com",
      );
    });

    test(`${route} may fetch from sanity-cdn.com but run nothing from it`, async ({ request }) => {
      const policy = await policyAt(request, route);
      const naming = Object.keys(policy).filter((name) => policy[name]!.includes("sanity-cdn"));
      expect(naming).toEqual(["connect-src"]);
    });

    test(`${route} shows Sanity's images, sign-in avatars and upload previews`, async ({
      request,
    }) => {
      const policy = await policyAt(request, route);
      expect(policy["img-src"]).toBe(
        "'self' data: blob: https://cdn.sanity.io https://lh3.googleusercontent.com https://avatars.githubusercontent.com",
      );
    });

    test(`${route} loads Sanity's fonts`, async ({ request }) => {
      const policy = await policyAt(request, route);
      expect(policy["font-src"]).toBe("'self' https://design-system-static.sanity.io");
    });

    test(`${route} allows no third-party script, Clarity and GA4 included`, async ({ request }) => {
      const policy = await policyAt(request, route);
      expect(policy["script-src"]).not.toMatch(/https?:/);
    });

    test(`${route} is not held to Trusted Types, since the Studio is Sanity's code`, async ({
      request,
    }) => {
      const response = await request.get(route);
      expect(response.headers()["content-security-policy-report-only"]).toBeUndefined();
    });
  }

  test("the marketing pages stay closed to Sanity", async ({ request }) => {
    for (const route of ["/", "/contact"]) {
      const policy = await policyAt(request, route);
      expect(policy["connect-src"]).not.toContain("sanity");
      expect(policy["img-src"]).not.toContain("sanity");
      expect(policy["font-src"]).toBe("'self'");
    }
  });

  for (const route of ["/studio", "/studio/structure"]) {
    test(`${route} keeps every other security header the site sends`, async ({ request }) => {
      const studio = (await request.get(route)).headers();
      const site = (await request.get("/contact")).headers();
      for (const name of [
        "x-frame-options",
        "strict-transport-security",
        "x-content-type-options",
        "referrer-policy",
        "permissions-policy",
        "cross-origin-opener-policy",
        "cross-origin-resource-policy",
        "reporting-endpoints",
      ]) {
        expect(studio[name], name).toBe(site[name]);
      }
      expect(studio["x-frame-options"]).toBe("DENY");
      expect(studio["x-robots-tag"]).toBe("noindex");
    });
  }
});

// The Sanity project this build's Studio is for.
const PROJECT = process.env["NEXT_PUBLIC_SANITY_PROJECT_ID"] ?? "nqc5m5ls";

// Sanity's font host refuses this origin's preflight for Inter; Sanity's to change.
const FONT_PREFLIGHT = /design-system-static\.sanity\.io\/\S+\.woff2/;
// WebKit's word that each of the preconnects to Sanity's API in Sanity's own
// page worked: an info line, not a fault.
const PRECONNECTED = new RegExp(
  `^Successfully preconnected to https://${PROJECT}\\.api\\.sanity\\.io/ \\(no url\\)$`,
);

test.describe("the Studio page", () => {
  // One pattern: Playwright reads two items, the second an object, as a
  // fixture's value and its options.
  test.use({ consoleAllow: [new RegExp(`${FONT_PREFLIGHT.source}|${PRECONNECTED.source}`)] });
  test("is Sanity's own page, with none of the site's chrome", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.locator("#sanity")).toBeAttached();
    await expect(page.locator("#sanity")).not.toBeEmpty();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.locator("#splash")).toHaveCount(0);
  });

  test("draws itself at /studio, never a second /studio under it", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.locator("#sanity")).not.toBeEmpty();
    // The Worker adds the slash (its assets), `next start` takes it away.
    expect(new URL(page.url()).pathname).toMatch(/^\/studio(\/(structure\b.*)?)?$/);
  });

  test("answers a route it draws itself, opened directly, with the same page", async ({
    request,
  }) => {
    const home = await request.get("/studio");
    const deep = await request.get("/studio/structure/blog;drafts.article");
    expect(deep.status()).toBe(200);
    expect(deep.headers()["content-type"]).toContain("text/html");
    expect(await deep.text()).toBe(await home.text());
  });

  test("answers a Studio file that is not there with a 404, never the page", async ({
    request,
  }) => {
    expect((await request.get("/studio/static/not-there.js")).status()).toBe(404);
  });

  test("is built for this build's Sanity project", async ({ page }) => {
    const asked = page.waitForRequest((request) =>
      request.url().startsWith(`https://${PROJECT}.api.sanity.io/`),
    );
    await page.goto("/studio");
    await asked;
  });

  test("loads no script from another origin", async ({ page }) => {
    const foreign: string[] = [];
    page.on("request", (request) => {
      if (
        request.resourceType() === "script" &&
        !request.url().startsWith(page.url().split("/studio")[0]!)
      ) {
        foreign.push(request.url());
      }
    });
    await page.goto("/studio");
    await expect(page.locator("script[src*='sanity-cdn']")).toHaveCount(0);
    expect(foreign).toEqual([]);
  });

  test("is noindex, by its page and by its header", async ({ page }) => {
    const response = await page.goto("/studio");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    expect(response!.headers()["x-robots-tag"]).toBe("noindex");
  });

  test("is not in the sitemap", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<urlset");
    expect(sitemap).not.toContain("/studio");
  });
});
