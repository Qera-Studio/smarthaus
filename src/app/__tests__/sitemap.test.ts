/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sitemap from "../sitemap";
import { LOCALES, localePath, type Locale } from "../../lib/locale";
import { appPages, metadataOf } from "../../__tests__/helpers/app-pages";
import { getDoc, getDocs } from "../../sanity/fetch";
import { ROUTES, routes } from "../../sanity/content";
import { POSTS } from "../../../sanity/seed/blog";
import { PRICING_PAGE } from "../../../sanity/seed/pricing-page";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";

// A dev preview and the e2e error fixture: noindex or 404 in production on
// their own terms. The Studio is outside [lang] and asserted in e2e.
const NOT_BROWSED = new Set(["/loader-preview", "/e2e-error"]);

/** The indexable pages, in both languages, by what their own metadata says. */
async function indexableRoutes(locales: readonly Locale[] = LOCALES): Promise<string[]> {
  const found: string[] = [];
  for (const locale of locales)
    for (const [route, file, slug] of appPages().filter(([r]) => !NOT_BROWSED.has(r))) {
      const robots = (await metadataOf(file, locale, slug)).robots as { index?: boolean };
      if (robots?.index === true) found.push(localePath(route, locale));
    }
  return found.sort();
}

const urls = async () => (await sitemap()).map((entry) => entry.url);
const route = (url: string) => new URL(url).pathname.replace(/^$/, "/");

describe("the sitemap", () => {
  it("lists exactly the pages whose metadata is indexable", async () => {
    // Each page's "Show in search" in the Studio decides both: the page's
    // robots line and its place here. The seed stands in for the dataset.
    const indexable = await indexableRoutes();
    expect(indexable.length).toBeGreaterThanOrEqual(6);
    expect((await urls()).map(route).sort()).toEqual(indexable);
  });

  it("lists each page in both languages, each naming the other", async () => {
    const entries = await sitemap();
    const contact = ["https://smarthaus.ae/contact", "https://smarthaus.ae/ar/contact"];
    for (const url of contact) {
      expect(entries.find((e) => e.url === url)?.alternates).toEqual({
        languages: { en: contact[0], ar: contact[1] },
      });
    }
    expect(entries.find((e) => e.url === "https://smarthaus.ae/ar")?.alternates).toEqual({
      languages: { en: "https://smarthaus.ae", ar: "https://smarthaus.ae/ar" },
    });
    expect(entries.length).toBe(2 * entries.filter((e) => !e.url.includes("/ar")).length);
  });

  it("knows every routed page, so a new route is not silently left out", async () => {
    const routed = (await routes()).map((r) => r.path).sort();
    expect(
      appPages()
        .map(([path]) => path)
        .filter((path) => !NOT_BROWSED.has(path))
        .sort(),
    ).toEqual(routed);
  });

  it("adds one route per article to the routes that are code", async () => {
    const all = (await routes()).map((r) => r.path);
    expect(all.slice(0, ROUTES.length)).toEqual(ROUTES.map((r) => r.path));
    expect(all.slice(ROUTES.length).sort()).toEqual(POSTS.map((p) => `/blog/${p.slug}`).sort());
  });

  it("lists an article only once it is in search, and the articles page itself", async () => {
    // Every seeded article is in search since 2026-11-20, so one is switched
    // off here: neither half of the rule may be vacuous.
    const off = POSTS[1]!.slug;
    const seed = jest.requireActual("../../../sanity/seed") as {
      seedDocs: (type: string) => { slug: string; seo: object }[];
    };
    jest
      .mocked(getDocs)
      .mockImplementation(async (type: string) =>
        seed
          .seedDocs(type)
          .map((doc) => (doc.slug === off ? { ...doc, seo: { ...doc.seo, index: false } } : doc)),
      );
    try {
      const listed = (await urls()).map(route);
      expect(listed).toContain("/blog");
      for (const post of POSTS) {
        expect(listed.includes(`/blog/${post.slug}`)).toBe(post.slug !== off);
      }
    } finally {
      jest.mocked(getDocs).mockImplementation(async (type: string) => seed.seedDocs(type));
    }
  });

  it("uses absolute URLs on the canonical host, with no trailing slash on the root", async () => {
    expect(await urls()).toEqual(
      expect.arrayContaining(["https://smarthaus.ae", "https://smarthaus.ae/contact"]),
    );
    for (const url of await urls()) expect(url).toMatch(/^https:\/\/smarthaus\.ae(\/[a-z-]+)*$/);
  });

  it("dates an entry by its document's last edit in Sanity", async () => {
    const edited = "2026-11-11T08:00:00Z";
    const seed = jest.requireActual("../../../sanity/seed") as { seedDoc: (id: string) => object };
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "contactPage" ? { ...seed.seedDoc(id), updatedAt: edited } : seed.seedDoc(id),
      );
    const entries = await sitemap();
    expect(entries.find((e) => e.url === "https://smarthaus.ae/contact")?.lastModified).toBe(
      edited,
    );
    jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
  });

  it("dates the articles page by the newer of its own edit and its newest article's", async () => {
    const seed = jest.requireActual("../../../sanity/seed") as {
      seedDoc: (id: string) => object;
      seedDocs: (type: string) => { slug: string }[];
    };
    const blog = () => sitemap().then((all) => all.find((e) => e.url.endsWith("/blog")));
    const own = "2026-11-14T08:00:00Z";
    const article = "2026-11-20T08:00:00Z";
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "blogPage" ? { ...seed.seedDoc(id), updatedAt: own } : seed.seedDoc(id),
      );
    jest
      .mocked(getDocs)
      .mockImplementation(async (type: string) =>
        seed.seedDocs(type).map((doc, i) => (i === 1 ? { ...doc, updatedAt: article } : doc)),
      );
    try {
      expect((await blog())?.lastModified).toBe(article);
      // An article older than the page leaves the page's own date.
      jest
        .mocked(getDocs)
        .mockImplementation(async (type: string) =>
          seed.seedDocs(type).map((doc) => ({ ...doc, updatedAt: "2026-11-01T08:00:00Z" })),
        );
      expect((await blog())?.lastModified).toBe(own);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
      jest.mocked(getDocs).mockImplementation(async (type: string) => seed.seedDocs(type));
    }
  });

  it("names a page's own pictures for image search, and never a stock one", async () => {
    // A stock picture is temporary and would put the wrong picture in Google
    // Images (2.1.0, section 10). Since 2026-12-13 the solution pages' menu
    // pictures and every article's main picture are the client's approved
    // ones; a picture inside an article is not listed.
    const pictured = (await sitemap()).filter((entry) => entry.images);
    const ours = POSTS.filter((post) => !post.image.stock);
    expect(ours.map((post) => post.slug).sort()).toEqual([
      "garage-doors-and-gates",
      "home-automation-cost-dubai",
      "installation-day",
      "one-home-five-vendors",
      "room-control-systems",
      "smart-home-in-an-existing-villa",
      "something-on-the-wall",
      "wifi-is-not-enough",
    ]);
    const menu = SITE_SETTINGS.solutionsMenu.items;
    const own = new Map<string, readonly string[]>([
      ...ours.map((post) => [`/blog/${post.slug}`, [post.image.src]] as const),
      ...menu.map((item) => [`/solutions/${item.id}`, [item.image.src]] as const),
      // The three between the packages and the comparison (2026-12-20).
      ["/packages", PRICING_PAGE.pictures.map((picture) => picture.src)],
    ]);
    expect(own.get("/packages")).toHaveLength(3);
    const expected = [...own.keys()].flatMap((path) => LOCALES.map((l) => localePath(path, l)));
    expect(pictured.map((entry) => route(entry.url)).sort()).toEqual(expected.sort());
    for (const entry of pictured) {
      const english = route(entry.url).replace(/^\/ar(?=\/)/, "");
      expect(entry.images).toEqual(own.get(english)!.map((src) => expect.stringContaining(src)));
    }
  });

  it("gives a solution page its menu picture, and none when its menu item has none", async () => {
    const seed = jest.requireActual("../../../sanity/seed") as {
      seedDoc: (id: string) => { solutionsMenu?: { items: { id: string; image?: object }[] } };
    };
    const lighting = (await routes()).find((r) => r.path === "/solutions/lighting")!;
    expect((await lighting.load()).pictures).toHaveLength(1);
    jest.mocked(getDoc).mockImplementation(async (id: string) => {
      const doc = seed.seedDoc(id);
      if (!doc.solutionsMenu) return doc;
      const items = doc.solutionsMenu.items.map(({ image, ...item }) =>
        item.id === "lighting" ? item : { ...item, image },
      );
      return { ...doc, solutionsMenu: { ...doc.solutionsMenu, items } };
    });
    try {
      expect((await lighting.load()).pictures).toEqual([]);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("invents no date for a document that has none", async () => {
    // The seed carries no edit times; Sanity always does.
    for (const entry of await sitemap()) expect(entry).not.toHaveProperty("lastModified");
  });

  it("carries no changefreq or priority, which Google ignores", async () => {
    for (const entry of await sitemap()) {
      expect(entry).not.toHaveProperty("changeFrequency");
      expect(entry).not.toHaveProperty("priority");
    }
  });
});

describe("the Lighthouse gate", () => {
  type Group = { matchingUrlPattern: string; assertions: Record<string, unknown> };
  const lhci = JSON.parse(readFileSync(join(__dirname, "../../../lighthouserc.json"), "utf8"));
  const urls: string[] = lhci.ci.collect.url;
  const groups: Group[] = lhci.ci.assert.assertMatrix;
  const groupsFor = (url: string) =>
    groups.filter((group) => new RegExp(group.matchingUrlPattern).test(url));
  const routeOf = (url: string) => new URL(url).pathname;

  it("measures a phone with applied throttling, not the desktop preset or a simulation", () => {
    expect(lhci.ci.collect.settings).toEqual({ throttlingMethod: "devtools" });
  });

  it("errors on every assertion except the two the accepted-risk record names", () => {
    // Phase 5 merged with performance and TBT as warnings (decided
    // 2026-09-28); Phase 5b restores them. This fails if anything else is
    // downgraded, and fails once the risk row is resolved while they are
    // still warnings, so the downgrade cannot outlive its record.
    const warns = groups.flatMap((group) =>
      Object.entries(group.assertions)
        .filter(([, value]) => Array.isArray(value) && value[0] === "warn")
        .map(([id]) => id),
    );
    const risks = readFileSync(
      join(__dirname, "../../../docs/launch-gate/accepted-risks.md"),
      "utf8",
    );
    const open = risks
      .split("\n")
      .find((line) => line.includes("Total Blocking Time are warnings"));
    if (warns.length > 0) {
      expect(warns.sort()).toEqual(["categories:performance", "total-blocking-time"]);
      expect(open).toBeDefined(); // an accepted-risk row must name the warnings
      // The last cell is "Resolved": empty while the warnings stand.
      expect(
        open!
          .trim()
          .replace(/\|\s*$/, "")
          .split("|")
          .at(-1)!
          .trim(),
      ).toBe("");
    }
    for (const group of groups) {
      for (const value of Object.values(group.assertions)) {
        expect(["error", "warn"]).toContain((value as [string])[0]);
      }
    }
  });

  it("holds every URL to the performance, accessibility and budget assertions", () => {
    for (const url of urls) {
      const ids = groupsFor(url).flatMap((group) => Object.keys(group.assertions));
      expect({ url, ids }).toEqual({
        url,
        ids: expect.arrayContaining([
          "categories:performance",
          "categories:accessibility",
          "largest-contentful-paint",
          "resource-summary:script:size",
        ]),
      });
    }
  });

  it("holds every indexable URL to the whole SEO category, and exempts only noindex ones", async () => {
    const indexable = await indexableRoutes(["en"]);
    for (const url of urls) {
      const hasCategory = groupsFor(url).some((group) => "categories:seo" in group.assertions);
      // A noindex page fails is-crawlable by design, so it is held to every
      // other SEO audit instead; an indexable page gets the category.
      expect({ url, hasCategory }).toEqual({ url, hasCategory: indexable.includes(routeOf(url)) });
      if (!hasCategory) {
        const ids = groupsFor(url).flatMap((group) => Object.keys(group.assertions));
        expect(ids).toEqual(
          expect.arrayContaining(["document-title", "meta-description", "canonical"]),
        );
        expect(ids).not.toContain("is-crawlable");
      }
    }
  });
});
