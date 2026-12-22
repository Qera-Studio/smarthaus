import { jsonLdBytes } from "../JsonLd";
import { articleGraph, pageGraph, siteGraph, SITE_URL } from "../schema";
import { postInput } from "../../Blog/post-metadata";
import { seedDoc, seedDocs } from "../../../../sanity/seed";
import { PRICING_PAGE } from "../../../../sanity/seed/pricing-page";
import type { BlogPage, Post, SiteSettings } from "../../../sanity/types";

// SEO System §9, §18-19: every value is one the page prints, and a noindex article gets none.

type Node = Record<string, unknown>;

const input = {
  path: "/blog/one-home-five-vendors",
  title: "One home, five vendors: the piecemeal cost",
  absolute: false,
  description: "d".repeat(140),
  index: true,
};
const post = {
  title: "One home, five vendors: the hidden cost of a piecemeal smart home",
  author: "Sunil Pareek",
  date: "2026-11-05",
  image: { src: "https://cdn.sanity.io/images/p/d/abc-1000x562.png" },
};
const blog = { path: "/blog", name: "Articles" };
const URL = `${SITE_URL}/blog/one-home-five-vendors`;

const graph = articleGraph(input, post, blog);
const nodes = graph["@graph"] as Node[];
const byType = (type: string) => nodes.find((n) => n["@type"] === type)!;

describe("articleGraph", () => {
  it("is schema.org, with three nodes: the page, the article, the breadcrumb", () => {
    expect(graph["@context"]).toBe("https://schema.org");
    expect(nodes.map((n) => n["@type"])).toEqual(["WebPage", "BlogPosting", "BreadcrumbList"]);
  });

  it("gives each node a persistent id on the canonical host", () => {
    expect(nodes.map((n) => n["@id"])).toEqual([
      `${URL}#webpage`,
      `${URL}#article`,
      `${URL}#breadcrumb`,
    ]);
  });

  it("names the page as the search result does, and ties it to the site", () => {
    expect(byType("WebPage")).toMatchObject({
      url: URL,
      name: "One home, five vendors: the piecemeal cost | Smarthaus",
      description: input.description,
      inLanguage: "en",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      breadcrumb: { "@id": `${URL}#breadcrumb` },
    });
  });

  it("headlines the article with its own title, not the shortened search title", () => {
    expect(byType("BlogPosting").headline).toBe(post.title);
  });

  it("says who wrote it and when it was published", () => {
    expect(byType("BlogPosting")).toMatchObject({
      author: { "@type": "Person", name: "Sunil Pareek", jobTitle: "Managing Director" },
      datePublished: "2026-11-05",
      inLanguage: "en",
    });
  });

  it("says the author works for the business the layout describes, by id", () => {
    expect(byType("BlogPosting").author).toEqual({
      "@type": "Person",
      name: "Sunil Pareek",
      jobTitle: "Managing Director",
      worksFor: { "@id": `${SITE_URL}/#organization` },
    });
  });

  it("gives the author his title, Managing Director (Shivanshu, 2026-12-19)", () => {
    expect(byType("BlogPosting").author).toHaveProperty("jobTitle", "Managing Director");
  });

  it("gives another byline no title, never Sunil Pareek's", () => {
    const other = articleGraph(input, { ...post, author: "Nadia Haddad" }, blog);
    const article = (other["@graph"] as Node[]).find((n) => n["@type"] === "BlogPosting")!;
    expect(article.author).toEqual({
      "@type": "Person",
      name: "Nadia Haddad",
      worksFor: { "@id": `${SITE_URL}/#organization` },
    });
  });

  it("names the business the layout describes as its publisher, by id", () => {
    expect(byType("BlogPosting").publisher).toEqual({ "@id": `${SITE_URL}/#organization` });
  });

  it("points at its main picture and the page it is the subject of", () => {
    expect(byType("BlogPosting")).toMatchObject({
      image: post.image.src,
      mainEntityOfPage: { "@id": `${URL}#webpage` },
    });
  });

  it("walks home, the articles page, then the article", () => {
    const items = byType("BreadcrumbList").itemListElement as Node[];
    expect(items).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Articles", item: `${SITE_URL}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: URL },
    ]);
  });

  it("names the middle step as the articles page names itself", () => {
    const renamed = articleGraph(input, post, { path: "/blog", name: "Journal" });
    const items = (renamed["@graph"] as Node[])[2]!.itemListElement as Node[];
    expect(items[1]).toMatchObject({ name: "Journal" });
  });

  it("states the publication date as the last change until an editor marks one", () => {
    expect(byType("WebPage")).toMatchObject({ dateModified: post.date });
    expect(byType("BlogPosting")).toMatchObject({ dateModified: post.date });
  });

  it("states the editor's updated date on the page and the article, never Sanity's edit time", () => {
    const changed = { ...post, updated: "2026-11-13", updatedAt: "2026-12-22T08:00:00Z" };
    const edited = articleGraph(input, changed, blog)["@graph"] as Node[];
    expect(edited[0]).toMatchObject({ dateModified: "2026-11-13" });
    expect(edited[1]).toMatchObject({ dateModified: "2026-11-13", datePublished: "2026-11-05" });
  });

  // An Arabic article is the heaviest page after /ar/faq: 3,914 bytes for the garage one (row 237).
  it.each(["en", "ar"] as const)(
    "keeps every article's JSON-LD under SEO System §9's 4 KB in bytes, the business's included, in %s",
    (locale) => {
      const settings = seedDoc("siteSettings", locale) as SiteSettings;
      const site = jsonLdBytes(siteGraph(settings, PRICING_PAGE.tiers, locale));
      const articles = (seedDoc("blogPage", locale) as BlogPage).heading;
      const posts = (seedDocs("post", locale) as Post[]).filter((p) => p.seo.index);
      expect(posts.length).toBeGreaterThanOrEqual(6);
      for (const p of posts) {
        const own = articleGraph(postInput(p, locale), p, { path: "/blog", name: articles });
        expect([p.slug, site + jsonLdBytes(own) < 4096]).toEqual([p.slug, true]);
      }
    },
  );

  it("makes no claim the page does not: no rating, price, or word count", () => {
    const flat = JSON.stringify(graph);
    for (const key of ["aggregateRating", "review", "offers", "price", "wordCount", "sameAs"]) {
      expect(flat).not.toContain(`"${key}"`);
    }
  });

  it("refuses an article that is not in search", () => {
    expect(() => articleGraph({ ...input, index: false }, post, blog)).toThrow(
      "articleGraph: /blog/one-home-five-vendors is noindex and gets no schema",
    );
  });

  it("shares its ids for the site and the business with every other page", () => {
    const page = pageGraph({ ...input, path: "/about" })["@graph"] as Node[];
    expect(byType("WebPage").isPartOf).toEqual(page[0]!.isPartOf);
  });
});
