import { SITE_URL } from "../../lib/contact";
import { fullTitle } from "../../lib/metadata";
import { getDocs } from "../../sanity/fetch";
import type { BlogPage, Post } from "../../sanity/types";
import { seedDoc, seedDocs } from "../../../sanity/seed";
import { buildFeed, generateStaticParams } from "../[lang]/feed.xml/route";

// /feed.xml and /ar/feed.xml: the articles in search as RSS 2.0, linked from every page's head
// (SEO System, row 237). Read back as XML, so a stray "&" that breaks the feed fails here.

const parse = (text: string) => new DOMParser().parseFromString(text, "application/xml");
const items = (doc: Document) =>
  [...doc.querySelectorAll("item")].map((item) => ({
    title: item.querySelector("title")!.textContent,
    link: item.querySelector("link")!.textContent,
    guid: item.querySelector("guid")!.textContent,
    pubDate: item.querySelector("pubDate")!.textContent,
    description: item.querySelector("description")!.textContent,
  }));

describe("the articles' feed", () => {
  it("is built for both languages", () => {
    expect(generateStaticParams()).toEqual([{ lang: "en" }, { lang: "ar" }]);
  });

  it.each([
    ["en", "", "/feed.xml"],
    ["ar", "/ar", "/ar/feed.xml"],
  ] as const)(
    "lists every article in search, newest first, in %s",
    async (locale, prefix, self) => {
      const doc = parse(await buildFeed(locale));
      expect(doc.querySelector("parsererror")).toBeNull();
      const blog = seedDoc("blogPage", locale) as BlogPage;
      const channel = doc.querySelector("channel")!;
      expect(channel.querySelector(":scope > title")!.textContent).toBe(fullTitle(blog.seo));
      expect(channel.querySelector(":scope > link")!.textContent).toBe(`${SITE_URL}${prefix}/blog`);
      expect(channel.querySelector(":scope > description")!.textContent).toBe(blog.seo.description);
      expect(channel.querySelector(":scope > language")!.textContent).toBe(locale);
      expect(channel.getElementsByTagName("atom:link")[0]!.getAttribute("href")).toBe(
        `${SITE_URL}${self}`,
      );
      const posts = (seedDocs("post", locale) as Post[]).filter((post) => post.seo.index);
      expect(posts.length).toBeGreaterThanOrEqual(4);
      expect(items(doc)).toEqual(
        posts.map((post) => ({
          title: post.title,
          link: `${SITE_URL}${prefix}/blog/${post.slug}`,
          guid: `${SITE_URL}${prefix}/blog/${post.slug}`,
          pubDate: new Date(post.date).toUTCString(),
          description: post.seo.description,
        })),
      );
      expect(items(doc).map((item) => item.pubDate)).toEqual(
        [...posts]
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((post) => new Date(post.date).toUTCString()),
      );
    },
  );

  it("leaves out an article not in search, and keeps the feed well formed around any character", async () => {
    const [first, second] = seedDocs("post", "en") as Post[];
    jest.mocked(getDocs).mockResolvedValueOnce([
      { ...first!, title: `Fish & chips <"today"> it's`, seo: { ...first!.seo, index: true } },
      { ...second!, seo: { ...second!.seo, index: false } },
    ]);
    const doc = parse(await buildFeed("en"));
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(items(doc).map((item) => item.title)).toEqual([`Fish & chips <"today"> it's`]);
  });

  it("dates an item at midnight UTC on its publication day, as RSS writes a date", () => {
    expect(new Date("2026-11-12").toUTCString()).toBe("Thu, 12 Nov 2026 00:00:00 GMT");
  });
});
