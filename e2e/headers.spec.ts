import { test, expect } from "./fixtures";

/**
 * The security headers every route serves (Security System §8), on the pages
 * a visitor lands on and on the endpoints that are not pages at all.
 */

const ROUTES = ["/", "/contact", "/privacy", "/this-page-does-not-exist", "/api/csp-report"];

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

for (const route of ROUTES) {
  test.describe(route, () => {
    test("isolates the browsing context with COOP same-origin", async ({ request }) => {
      const headers = (await request.get(route)).headers();
      expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    });

    test("names the CSP report endpoint", async ({ request }) => {
      const headers = (await request.get(route)).headers();
      expect(headers["reporting-endpoints"]).toBe('csp-endpoint="/api/csp-report"');
    });

    test("reports enforced violations through both mechanisms", async ({ request }) => {
      const policy = directives((await request.get(route)).headers()["content-security-policy"]!);
      expect(policy["report-uri"]).toBe("/api/csp-report");
      expect(policy["report-to"]).toBe("csp-endpoint");
    });

    test("observes the strict policy in report-only mode", async ({ request }) => {
      const strict = (await request.get(route)).headers()["content-security-policy-report-only"];
      expect(strict, "report-only policy present").toBeTruthy();
      const policy = directives(strict!);
      // 'self' and the consent and splash boot scripts by their hashes. No
      // 'unsafe-inline': that is what makes this policy strict. No
      // 'wasm-unsafe-eval' either, since the villa's decoder left (2026-12-04).
      expect(policy["script-src"]).toMatch(
        /^'self' 'sha256-[A-Za-z0-9+/]{43}=' 'sha256-[A-Za-z0-9+/]{43}='$/,
      );
      expect(policy["style-src"]).toBe("'self'");
      expect(policy["report-uri"]).toBe("/api/csp-report");
      expect(policy["report-to"]).toBe("csp-endpoint");
    });
  });
}

test("the report-only policy differs from the enforced one only by 'unsafe-inline' and the boot hashes", async ({
  request,
}) => {
  const headers = (await request.get("/")).headers();
  const enforced = directives(headers["content-security-policy"]!);
  const strict = directives(headers["content-security-policy-report-only"]!);
  const without = (value: string) => value.replace(" 'unsafe-inline'", "");
  // The two boot scripts' hashes (consent, splash) stand in for
  // 'unsafe-inline' in the strict script-src only; see next.config.ts.
  const hash = /^'sha256-[A-Za-z0-9+/]{43}='$/;
  const strictScript = strict["script-src"]!.split(" ");
  const bootHashes = strictScript.filter((source) => hash.test(source));
  expect(bootHashes, "the strict policy allows both boot scripts by hash").toHaveLength(2);
  strict["script-src"] = strictScript.filter((source) => !hash.test(source)).join(" ");
  expect(enforced["script-src"]).not.toMatch(/'sha256-/);
  // upgrade-insecure-requests is absent from both under Playwright.
  expect(Object.keys(strict).sort()).toEqual(Object.keys(enforced).sort());
  for (const [name, value] of Object.entries(enforced)) {
    expect(strict[name], name).toBe(without(value));
  }
});

test.describe("/api/csp-report", () => {
  const legacy = {
    "csp-report": {
      "document-uri": "http://127.0.0.1/",
      "blocked-uri": "https://evil.example/x.js",
      "effective-directive": "script-src-elem",
    },
  };

  test("accepts a CSP report with 204 and an empty body", async ({ request }) => {
    const res = await request.post("/api/csp-report", {
      headers: { "content-type": "application/csp-report" },
      data: JSON.stringify(legacy),
    });
    expect(res.status()).toBe(204);
    expect(await res.text()).toBe("");
  });

  test("refuses JSON that is not a report", async ({ request }) => {
    const res = await request.post("/api/csp-report", {
      headers: { "content-type": "application/csp-report" },
      data: JSON.stringify({ hello: "world" }),
    });
    expect(res.status()).toBe(400);
  });

  test("refuses a body over 16KB", async ({ request }) => {
    const res = await request.post("/api/csp-report", {
      headers: { "content-type": "application/csp-report" },
      data: JSON.stringify({ "csp-report": { pad: "x".repeat(17_000) } }),
    });
    expect(res.status()).toBe(413);
  });

  test("does not answer GET", async ({ request }) => {
    expect((await request.get("/api/csp-report")).status()).toBe(405);
  });
});

test.describe("caching of public assets", () => {
  for (const path of [
    "/hero/villa.glb",
    "/hero/grid/r4_c4.webp",
    "/draco/draco_decoder.wasm",
    "/brand/smarthaus-mark.svg",
    "/icons/icon-192.png",
  ]) {
    test(`${path} is cached for a day and revalidated in the background, never immutable`, async ({
      request,
    }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const cache = res.headers()["cache-control"];
      expect(cache).toBe("public, max-age=86400, stale-while-revalidate=604800");
      // These keep their names when they change (Performance System §8).
      expect(cache).not.toContain("immutable");
    });
  }

  test("an HTML page is not given the asset cache", async ({ request }) => {
    const cache = (await request.get("/")).headers()["cache-control"] ?? "";
    expect(cache).not.toContain("stale-while-revalidate=604800");
  });
});

test.describe("addresses that send you elsewhere", () => {
  for (const [from, to] of [
    ["/index", "/"],
    ["/apple-touch-icon.png", "/apple-icon.png"],
    ["/apple-touch-icon-precomposed.png", "/apple-icon.png"],
  ]) {
    test(`${from} redirects for good to ${to}`, async ({ request }) => {
      const res = await request.get(from!, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(new URL(res.headers()["location"]!, "http://x").pathname).toBe(to);
    });
  }

  test("the icon it sends them to is there", async ({ request }) => {
    const res = await request.get("/apple-touch-icon.png");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  });
});

test.describe("files crawlers and researchers read", () => {
  test("every page names its sitemap in its head", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator('head link[rel="sitemap"]')).toHaveAttribute("href", "/sitemap.xml");
    await expect(page.locator('head link[rel="sitemap"]')).toHaveAttribute(
      "type",
      "application/xml",
    );
  });

  test("serves security.txt as plain text with a contact", async ({ request }) => {
    const res = await request.get("/.well-known/security.txt");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/^text\/plain/);
    expect(await res.text()).toContain("Contact: mailto:hello@smarthaus.ae");
  });

  test("serves robots.txt with the production rules outside a preview", async ({ request }) => {
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toMatch(/User-Agent: \*\s+Allow: \//i);
    expect(body).toContain("Sitemap: https://smarthaus.ae/sitemap.xml");
    // One group, for every crawler, AI training crawlers included
    // (decided 2026-09-28). Nothing is disallowed anywhere.
    expect(body).not.toMatch(/Disallow:/i);
    expect(body.match(/User-Agent:/gi)).toHaveLength(1);
  });
});

// Safari posts each violation as one Reporting API report labelled
// application/csp-report. The endpoint refused that shape with a 400 until
// 2026-09-28, so every Safari report was lost. The strict report-only policy
// reports inline styles on every page, so a page load is enough to prove it.
test("every CSP report the browser sends is accepted", async ({ page }) => {
  const refused: string[] = [];
  page.on("response", (response) => {
    if (!response.url().includes("/api/csp-report")) return;
    if (response.status() !== 204)
      refused.push(`${response.status()} ${response.request().headers()["content-type"]}`);
  });
  await page.goto("/pricing");
  await page.waitForTimeout(2_000);
  expect(refused).toEqual([]);
});
