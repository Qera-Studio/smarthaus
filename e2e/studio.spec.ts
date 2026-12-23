import { test, expect } from "./fixtures";

/**
 * The Sanity Studio at /studio: its own CSP, no site chrome, no third-party script and
 * no way into search. Nothing waits on Sanity's API, so its outages fail nothing here.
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

  test("keeps every other security header the site sends", async ({ request }) => {
    const headers = (await request.get("/studio")).headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  });
});

test.describe("the Studio page", () => {
  // Sanity's font host refuses this origin's preflight for Inter; Sanity's to change.
  test.use({ consoleAllow: [/design-system-static\.sanity\.io\/\S+\.woff2/] });
  test("stands alone: only main is drawn, no nav, footer, bar or banner", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.locator("[data-studio]")).toBeAttached();
    const drawn = await page.evaluate(() =>
      [...document.body.children]
        .filter((child) => getComputedStyle(child).display !== "none")
        .map((child) => child.tagName),
    );
    expect(drawn).toEqual(["MAIN"]);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
  });

  test("leaves main no room for the floating nav", async ({ page }) => {
    await page.goto("/studio");
    const padding = await page
      .locator("main")
      .evaluate((main) => getComputedStyle(main).paddingBlockEnd);
    expect(padding).toBe("0px");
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

  test("is noindex", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  });

  test("is not in the sitemap", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<urlset");
    expect(sitemap).not.toContain("/studio");
  });

  test("leaves the site's own chrome alone everywhere else", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.locator("[data-studio]")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toBeVisible();
  });
});
