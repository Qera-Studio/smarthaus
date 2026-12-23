import { screen, within } from "@testing-library/react";

import { renderServer } from "../../../__tests__/helpers/server";
import { POSTS } from "../../../../sanity/seed/blog";
import { readMinutes } from "../../../lib/reading-time";
import type { Post } from "../../../sanity/types";
import { ArticlePage, related, RELATED } from "../ArticlePage";

/**
 * One article's page, and the three it sends the reader to next. The related
 * articles are chosen, never picked by hand, so the choosing is what is
 * tested: the article itself is never among them, and a shared tag comes
 * before a newer date.
 */

const posts = [...POSTS].sort((a, b) => b.date.localeCompare(a.date));
const bySlug = (slug: string) => posts.find((p) => p.slug === slug)!;
const POST = bySlug("one-home-five-vendors");

const page = async (post: Post = POST, all: readonly Post[] = posts) =>
  (await renderServer(<ArticlePage post={post} posts={all} />)).container;

/** A made-up article, for cases the four published ones do not reach. */
const made = (slug: string, date: string, tags: string[]): Post => ({
  ...POST,
  slug,
  date,
  tags,
  title: `Article ${slug}`,
});

describe("related", () => {
  it("never includes the article itself", () => {
    for (const post of posts) {
      expect(related(post, posts).map((p) => p.slug)).not.toContain(post.slug);
    }
  });

  it("returns at most three", () => {
    expect(RELATED).toBe(3);
    const many = Array.from({ length: 8 }, (_, i) =>
      made(`x${"abcdefgh"[i]}`, `2026-01-0${i + 1}`, ["Design"]),
    );
    expect(related(made("self", "2026-02-01", ["Design"]), many)).toHaveLength(3);
  });

  it("puts those that share a tag first, newest first among them", () => {
    const self = made("self", "2026-05-01", ["Security"]);
    const others = [
      made("newest-unrelated", "2026-04-04", ["Design"]),
      made("newer-shared", "2026-04-03", ["Security", "Planning"]),
      made("older-unrelated", "2026-04-02", ["Networking"]),
      made("older-shared", "2026-04-01", ["Security"]),
    ];
    expect(related(self, [self, ...others]).map((p) => p.slug)).toEqual([
      "newer-shared",
      "older-shared",
      "newest-unrelated",
    ]);
  });

  it("fills with the newest others when none shares a tag", () => {
    const self = made("self", "2026-05-01", ["Security"]);
    const others = [
      made("a", "2026-04-04", ["Design"]),
      made("b", "2026-04-03", ["Design"]),
      made("c", "2026-04-02", ["Design"]),
      made("d", "2026-04-01", ["Design"]),
    ];
    expect(related(self, [self, ...others]).map((p) => p.slug)).toEqual(["a", "b", "c"]);
  });

  it("returns fewer when there are fewer, and none for an only article", () => {
    const self = made("self", "2026-05-01", ["Security"]);
    expect(related(self, [self, made("a", "2026-04-04", ["Design"])])).toHaveLength(1);
    expect(related(self, [self])).toEqual([]);
    expect(related(self, [])).toEqual([]);
  });

  it.each([
    [
      "one-home-five-vendors",
      ["garage-doors-and-gates", "home-automation-cost-dubai", "room-control-systems"],
    ],
    [
      "garage-doors-and-gates",
      ["room-control-systems", "one-home-five-vendors", "something-on-the-wall"],
    ],
    [
      "home-automation-cost-dubai",
      ["room-control-systems", "smart-home-in-an-existing-villa", "installation-day"],
    ],
  ])("sends the reader of %s on to these three, in this order", (slug, next) => {
    expect(related(bySlug(slug), posts).map((p) => p.slug)).toEqual(next);
  });

  it("does not reorder the list it was given", () => {
    const before = posts.map((p) => p.slug);
    related(POST, posts);
    expect(posts.map((p) => p.slug)).toEqual(before);
  });

  it.each(posts.map((p) => [p.slug, p] as const))(
    "offers three others after %s, those sharing a tag before the rest",
    (_slug, post) => {
      const next = related(post, posts);
      expect(next).toHaveLength(3);
      expect(next.map((p) => p.slug)).not.toContain(post.slug);
      const shares = next.map((p) => p.tags.some((tag) => post.tags.includes(tag)));
      expect(shares).toEqual([...shares].sort((a, b) => Number(b) - Number(a)));
    },
  );
});

describe("ArticlePage", () => {
  it("has one h1, the article's title", async () => {
    await page();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(POST.title);
  });

  it("says when the article was updated only once an editor has marked it", async () => {
    // Its own row in the details, never on the cards (row 237).
    await page();
    expect(screen.queryByText("updated:")).toBeNull();
    await page({ ...POST, updated: "2026-12-20" });
    const row = screen.getByText("updated:").parentElement!;
    expect(row.querySelector("time")).toHaveAttribute("datetime", "2026-12-20");
  });

  it("sets the main picture alone until an editor writes its caption, then as a figure with it", async () => {
    // Exactly as before the field came, so the page is unchanged until text arrives (row 237).
    const bare = await page();
    expect(bare.querySelector(".heroFigure")).toBeNull();
    expect(bare.querySelector(".hero")!.parentElement!.tagName).toBe("ARTICLE");
    const figure = (await page({ ...POST, imageCaption: "The villa at dusk." })).querySelector(
      ".heroFigure",
    )!;
    expect(figure.tagName).toBe("FIGURE");
    expect(figure.querySelector(".hero img")).toHaveAttribute("alt", POST.image.alt);
    expect(within(figure as HTMLElement).getByText("The villa at dusk.").tagName).toBe(
      "FIGCAPTION",
    );
  });

  it("offers the way back to the articles page, first", async () => {
    await page();
    const back = screen.getByRole("link", { name: "Back" });
    expect(back).toHaveAttribute("href", "/blog");
    expect(screen.getAllByRole("link")[0]).toBe(back);
  });

  it("hides the back arrow from a screen reader", async () => {
    const icon = (await page()).querySelector(".backIcon")!;
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toBeEmptyDOMElement();
  });

  it("wraps the title, the picture and the text in one article", async () => {
    const article = (await page()).querySelector("article.article")!;
    expect(within(article as HTMLElement).getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(article.querySelector(".hero img")).not.toBeNull();
    expect(article.querySelector(".body")).not.toBeNull();
  });

  it("says who wrote it, what it is about, when, and how long it reads, as terms and values", async () => {
    const root = await page();
    const terms = Array.from(root.querySelectorAll("dl dt"), (dt) => dt.textContent);
    expect(terms).toEqual(["by:", "tags:", "date:", "read:"]);
    const values = root.querySelectorAll("dl dd");
    expect(values[0]).toHaveTextContent("Sunil Pareek");
    expect(values[2]).toHaveTextContent("5 November 2026");
    expect(values[3]).toHaveTextContent(/^3 min$/);
  });

  it("counts the reading time from this article's own text", async () => {
    const short = { ...POST, body: POST.body.slice(0, 1) };
    expect((await page(short)).querySelectorAll("dl dd")[3]).toHaveTextContent(/^1 min$/);
  });

  it.each(posts.map((p) => [p.slug, p] as const))(
    "gives %s the same minutes as its card",
    async (_slug, p) => {
      const value = (await page(p)).querySelectorAll("dl dd")[3]!.textContent;
      expect(value).toBe(`${readMinutes(p.body)} min`);
    },
  );

  it("lists every tag the article carries, in order", async () => {
    const tags = (await page()).querySelectorAll("dl ul li");
    expect(Array.from(tags, (li) => li.textContent)).toEqual(POST.tags);
  });

  // Sanity keeps a stored tag the list no longer offers.
  it("lists a tag the interface has no word for by its stored name", async () => {
    const tags = (await page(made("lit", POST.date, ["Security", "Lighting"]))).querySelectorAll(
      "dl ul li",
    );
    expect(Array.from(tags, (li) => li.textContent)).toEqual(["Security", "Lighting"]);
  });

  it("states the date for machines as well as people", async () => {
    const time = (await page()).querySelector("dl time")!;
    expect(time).toHaveAttribute("datetime", POST.date);
  });

  it("describes the main picture, which carries meaning here", async () => {
    const img = (await page()).querySelector(".hero img")!;
    expect(img).toHaveAttribute("alt", POST.image.alt);
    expect(img).toHaveAttribute("width", String(POST.image.width));
    expect(img).toHaveAttribute("height", String(POST.image.height));
  });

  it("fetches the main picture first: it is the page's largest paint", async () => {
    const img = (await page()).querySelector(".hero img")!;
    expect(img).toHaveAttribute("fetchpriority", "high");
    expect(img).toHaveAttribute("loading", "eager");
  });

  it("is the only picture fetched at high priority", async () => {
    expect((await page()).querySelectorAll('img[fetchpriority="high"]')).toHaveLength(1);
  });

  it("prints the article's text", async () => {
    const root = await page();
    expect(root).toHaveTextContent("Most smart homes in Dubai aren’t designed. They pile up.");
    expect(
      screen.getByRole("heading", { level: 2, name: "Where it starts to break" }),
    ).toBeInTheDocument();
  });

  it("is hooked for tests and the page's own checks", async () => {
    expect((await page()).firstElementChild).toHaveAttribute("data-blog-article", "");
  });
});

describe("ArticlePage, the related articles", () => {
  it("is a region named by its heading", async () => {
    await page();
    const region = screen.getByRole("region", { name: "Related articles" });
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent("Related articles");
  });

  it("comes after the article, not inside it", async () => {
    const root = await page();
    const article = root.querySelector("article.article")!;
    const region = screen.getByRole("region", { name: "Related articles" });
    expect(article.contains(region)).toBe(false);
    expect(article.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("lists the chosen articles as cards titled one level under the heading", async () => {
    await page();
    const region = screen.getByRole("region", { name: "Related articles" });
    const cards = within(region).getAllByRole("listitem");
    expect(cards.map((li) => within(li).getByRole("heading", { level: 3 }).textContent)).toEqual(
      related(POST, posts).map((p) => p.title),
    );
  });

  it("links each card to its article", async () => {
    await page();
    for (const other of related(POST, posts)) {
      expect(screen.getByRole("link", { name: other.title })).toHaveAttribute(
        "href",
        `/blog/${other.slug}`,
      );
    }
  });

  it("does not link to the article being read", async () => {
    await page();
    expect(screen.queryByRole("link", { name: POST.title })).toBeNull();
  });

  it("is left out altogether for an only article", async () => {
    await page(POST, [POST]);
    expect(screen.queryByRole("region", { name: "Related articles" })).toBeNull();
    expect(screen.queryByRole("list", { name: /related/i })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).not.toContain(
      "Related articles",
    );
  });

  it("keeps the heading order whole: h1, then h2s, with h3 only under one", async () => {
    const levels = Array.from((await page()).querySelectorAll("h1, h2, h3"), (h) =>
      Number(h.tagName[1]),
    );
    expect(levels[0]).toBe(1);
    levels.forEach((level, i) => {
      if (i > 0) expect(level - levels[i - 1]!).toBeLessThanOrEqual(1);
    });
  });
});

describe("ArticlePage, across the published articles", () => {
  it.each(posts.map((p) => [p.slug, p] as const))("renders %s whole", async (_slug, post) => {
    const root = await page(post);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(post.title);
    expect(root.querySelector("dl dd")).toHaveTextContent(post.author);
    expect(root.querySelectorAll(".body > *").length).toBeGreaterThan(5);
  });
});
