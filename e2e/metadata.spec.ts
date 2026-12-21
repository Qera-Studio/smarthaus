import { test, expect } from "./fixtures";

/**
 * What the built HTML tells crawlers and social cards, per route. The unit
 * suite checks the helper; this checks what Next actually emits, since its
 * shallow metadata merge is where og:url "/" leaked onto every page before.
 *
 * Desktop Chrome only: the head is the same markup on every device.
 */
const SITE = "https://smarthaus.ae";
// An article's own head (one og:image, its picture) is in e2e/blog.spec.ts. A
// solution page has one too, its menu picture, since that stopped being stock
// (2026-12-13), and so have About and Contact (2026-12-19); every other page
// has the site's two cards.
const OWN_CARD: Record<string, RegExp> = {
  "/about": /-2560x1440\.jpg\?w=1200&h=630&fit=crop&auto=format$/,
  "/contact":
    /-1920x2560\.jpg\?w=1200&h=630&fit=crop&crop=focalpoint&fp-x=0\.5&fp-y=0\.76&auto=format$/,
};
const SOLUTION_CARD = /-1817x2272\.jpg\?w=1200&h=630&fit=crop&auto=format$/;
const INDEXABLE = [
  "/",
  "/contact",
  "/visit",
  "/about",
  "/accessibility",
  "/blog",
  "/packages",
  "/faq",
  // Reviewed and approved as written; in search since 2026-11-20.
  "/solutions/cameras",
  "/solutions/lighting",
  "/solutions/audio",
  "/solutions/ac",
  "/solutions/garage",
  "/solutions/smart-lock",
  "/solutions/wall-controller",
  "/solutions/curtains",
  // In effect at 1.0.0 since Shivanshu's confirmation of 2026-12-12.
  "/privacy",
  "/terms",
];
const NOINDEX = ["/cookie-preferences", "/solutions", "/designers", "/developers"];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "the head is identical on every device");
});

for (const route of [...INDEXABLE, ...NOINDEX]) {
  test(`${route}: canonical, og:url and robots agree`, async ({ page }) => {
    await page.goto(route);
    const url = route === "/" ? SITE : `${SITE}${route}`;
    const head = page.locator("head");
    // Next writes the root canonical with a trailing slash.
    const canonical = await head.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical?.replace(/\/$/, "")).toBe(url);
    const ogUrl = await head.locator('meta[property="og:url"]').getAttribute("content");
    expect(ogUrl?.replace(/\/$/, "")).toBe(url);
    const images = head.locator('meta[property="og:image"]');
    const own = /^\/solutions\/./.test(route) ? SOLUTION_CARD : OWN_CARD[route];
    if (own) {
      await expect(images).toHaveCount(1);
      const card = await images.getAttribute("content");
      expect(card).toMatch(/^https:\/\/cdn\.sanity\.io\/images\//);
      expect(card).toMatch(own);
    } else await expect(images).toHaveCount(2);
    await expect(head.locator('meta[property="og:site_name"]')).toHaveAttribute(
      "content",
      "Smarthaus",
    );

    const robots = await head.locator('meta[name="robots"]').getAttribute("content");
    if (INDEXABLE.includes(route)) {
      expect(robots).toBe(
        "index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1",
      );
      const title = await page.title();
      expect(title.length).toBeGreaterThanOrEqual(30);
      expect(title.length).toBeLessThanOrEqual(60);
    } else {
      expect(robots).toBe("noindex, follow");
    }
  });
}

for (const route of [...INDEXABLE, ...NOINDEX]) {
  test(`${route}: its JSON-LD parses and stays within SEO System §9's limits`, async ({ page }) => {
    await page.goto(route);
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ""));
    expect(blocks.length).toBeGreaterThanOrEqual(1);
    expect(blocks.length).toBeLessThanOrEqual(4);
    expect(blocks.join("").length).toBeLessThan(4096);
    const parsed = blocks.map(
      (block) =>
        JSON.parse(block) as {
          "@graph"?: { "@type": string; url?: string; name?: string; provider?: object }[];
        },
    );
    const graph = parsed.flatMap((block) => block["@graph"] ?? []);
    expect(graph.filter((node) => node["@type"] === "LocalBusiness")).toHaveLength(1);

    const pages = graph.filter((node) => node["@type"] === "WebPage");
    if (INDEXABLE.includes(route)) {
      expect(pages).toHaveLength(1);
      expect(pages[0]!.url).toBe(route === "/" ? SITE : `${SITE}${route}`);
    } else {
      // No page schema on a page that refuses indexing.
      expect(pages).toHaveLength(0);
    }

    // A solution page names the service it offers as its heading shows it.
    const services = graph.filter((node) => node["@type"] === "Service");
    if (route.startsWith("/solutions/")) {
      expect(services).toHaveLength(1);
      expect(services[0]!.name).toBe((await page.locator("h1").textContent())?.trim());
      expect(services[0]!.provider).toEqual({ "@id": `${SITE}/#organization` });
    } else if (route === "/visit") {
      // The visit is the service, named in the page's words rather than its
      // heading, which is an invitation ("Let us visit you").
      expect(services).toHaveLength(1);
      await expect(page.locator("main")).toContainText(services[0]!.name!, { ignoreCase: true });
      expect(services[0]!.provider).toEqual({ "@id": `${SITE}/#organization` });
    } else {
      expect(services).toHaveLength(0);
    }
  });
}
