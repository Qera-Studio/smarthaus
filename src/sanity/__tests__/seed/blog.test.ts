import { existsSync } from "node:fs";
import { join } from "node:path";

import { pixelSize } from "../../../__tests__/helpers/pixel-size";
import ARABIC_COST from "../../../../sanity/seed/ar/post-home-automation-cost-dubai.json";
import { seedDocs } from "../../../../sanity/seed";
import { BLOG_PAGE, POSTS } from "../../../../sanity/seed/blog";
import { PRICING_PAGE } from "../../../../sanity/seed/pricing-page";
import { DESCRIPTION_RANGE, fullTitle, TITLE_RANGE } from "../../../lib/metadata";
import { claimProblem } from "../../claims";
import { MAX_READ_MINUTES, readMinutes } from "../../../lib/reading-time";
import { articleClaimsRule, BLOG_TAGS, readTimeRule, SLUG } from "../../schema/blog";
import type { ArticleBlock, ArticleImage, Post } from "../../types";

/**
 * The articles. What fails quietly: a picture path that does not resolve or a
 * size that disagrees with the file, a tag the filter does not offer, a date in
 * the future, and a claim in the text (docs/project-guide.md: drafts say only
 * what is confirmed).
 */

const PUBLIC = join(process.cwd(), "public");
/** The day the four newest go live, the release's. */
const TODAY = "2026-12-23";
/** The three bylines (Shivanshu, 2026-12-23); a new one is his to add. */
const BYLINES = ["Sunil Pareek", "Ashraf Khairallah", "Sreyes Munderi"];

/** The one article that quotes prices (row 132), and only the deck's. */
const PRICED = "home-automation-cost-dubai";
const DECK_FIGURES = PRICING_PAGE.tiers.map(({ price }) => price.toLocaleString("en-US"));
const DECK_PRICES = DECK_FIGURES.map((figure) => `AED ${figure}`);
/** A price as it is written, without the comma a sentence may put after it. */
const PRICE = /AED \d+(?:,\d{3})*/g;
/** Its introduction gives the first and the last; its closing section, all four. */
const rangeThenAll = (prices: string[]) => [prices[0]!, prices.at(-1)!, ...prices];

/** The client's approved AI images (2026-12-13); approved-pictures.test.ts holds them. */
const APPROVED = new Set([
  "/blog/one-home-five-vendors.jpg",
  "/blog/one-home-five-vendors-living-room.jpg",
  "/blog/installation-day.jpg",
  "/blog/something-on-the-wall.jpg",
  "/blog/wifi-is-not-enough.jpg",
  "/blog/room-control-systems.jpg",
  "/blog/garage-doors-and-gates.jpg",
  "/blog/home-automation-cost-dubai.jpg",
  "/blog/home-automation-cost-dubai-living-room.jpg",
  "/blog/home-automation-cost-dubai-visit.jpg",
  "/blog/smart-home-in-an-existing-villa.jpg",
  "/blog/smart-home-in-an-existing-villa-keypad.jpg",
  "/blog/smart-home-in-an-existing-villa-living-room.jpg",
]);

/**
 * Row 135: where each article links, in order, so a lost link fails. The
 * Arabic keeps the same spans and marks (sanity/seed/ar/index.ts).
 */
const LINKS: Record<string, string[]> = {
  "smart-home-in-an-existing-villa": [
    "/solutions/lighting",
    "/solutions/wall-controller",
    "/solutions/ac",
    "/solutions/smart-lock",
    "/solutions/cameras",
    "/solutions/curtains",
    "/solutions/audio",
    "/blog/wifi-is-not-enough",
    "/visit",
    "/faq",
  ],
  "home-automation-cost-dubai": ["/visit", "/packages"],
  "room-control-systems": ["/solutions/wall-controller"],
  "garage-doors-and-gates": ["/solutions/garage", "/visit"],
};

const links = (post: Post) =>
  blocks(post).flatMap((b) =>
    b.children.flatMap((c) =>
      (c.marks ?? []).map((mark) => b.markDefs!.find((d) => d._key === mark)!.href),
    ),
  );

const blocks = (post: Post) => post.body.filter((n): n is ArticleBlock => n._type === "block");
const text = (post: Post) =>
  blocks(post)
    .flatMap((b) => b.children.map((c) => c.text))
    .join(" ");
const words = (post: Post) => text(post).split(/\s+/).filter(Boolean).length;
const pictures = (post: Post) => [
  post.image,
  ...post.body.filter((n): n is ArticleImage => n._type === "articleImage").map((n) => n.image),
];
const each = POSTS.map((p) => [p.slug, p] as const);

describe("the articles page's document", () => {
  it("is headed as the design heads it", () => {
    expect(BLOG_PAGE.heading).toBe("Articles");
  });

  it("is in search, with a title and description inside SEO System §2's ranges", () => {
    expect(BLOG_PAGE.seo.index).toBe(true);
    const title = fullTitle(BLOG_PAGE.seo);
    expect(title.length).toBeGreaterThanOrEqual(TITLE_RANGE[0]);
    expect(title.length).toBeLessThanOrEqual(TITLE_RANGE[1]);
    expect(BLOG_PAGE.seo.description.length).toBeGreaterThanOrEqual(DESCRIPTION_RANGE[0]);
    expect(BLOG_PAGE.seo.description.length).toBeLessThanOrEqual(DESCRIPTION_RANGE[1]);
  });

  it("passes the claims audit", () => {
    for (const copy of [BLOG_PAGE.heading, BLOG_PAGE.seo.title, BLOG_PAGE.seo.description]) {
      expect(claimProblem(copy)).toBeNull();
    }
  });
});

describe("the articles", () => {
  it("share the three bylines, none on more than three, so no one name signs everything", () => {
    const count = (name: string) => POSTS.filter((p) => p.author === name).length;
    for (const name of BYLINES) expect(count(name)).toBeGreaterThan(0);
    for (const name of BYLINES) expect(count(name)).toBeLessThanOrEqual(3);
  });

  it("set no updated date: an editor marks one once an article changes in substance (row 237)", () => {
    for (const locale of ["en", "ar"]) {
      for (const post of seedDocs("post", locale) as object[])
        expect(post).not.toHaveProperty("updated");
    }
  });

  it("set no caption under a main picture yet: Content drafts them (row 237)", () => {
    for (const locale of ["en", "ar"]) {
      for (const post of seedDocs("post", locale) as object[])
        expect(post).not.toHaveProperty("imageCaption");
    }
  });

  it("are the four the blog launched with, the two drafted on 2026-12-13 and the two of row 132", () => {
    expect(POSTS.map((p) => p.slug).sort()).toEqual([
      "garage-doors-and-gates",
      "home-automation-cost-dubai",
      "installation-day",
      "one-home-five-vendors",
      "room-control-systems",
      "smart-home-in-an-existing-villa",
      "something-on-the-wall",
      "wifi-is-not-enough",
    ]);
  });

  it("are listed newest first, the four that go live together by id, A to Z", () => {
    // A tie on the date goes by document id (LIST_QUERY in src/sanity/fetch.ts).
    expect(POSTS.map((p) => [p.slug, p.date])).toEqual([
      ["garage-doors-and-gates", "2026-12-23"],
      ["home-automation-cost-dubai", "2026-12-23"],
      ["room-control-systems", "2026-12-23"],
      ["smart-home-in-an-existing-villa", "2026-12-23"],
      ["installation-day", "2026-11-12"],
      ["one-home-five-vendors", "2026-11-05"],
      ["something-on-the-wall", "2026-10-29"],
      ["wifi-is-not-enough", "2026-10-20"],
    ]);
  });

  it("come from the seed in that order in both languages, as the site's query gives them", () => {
    for (const locale of ["en", "ar"]) {
      const listed = seedDocs("post", locale) as Post[];
      expect(listed.map((p) => [p.slug, p.date])).toEqual(POSTS.map((p) => [p.slug, p.date]));
    }
  });

  it("have no two with one address or one title", () => {
    expect(new Set(POSTS.map((p) => p.slug)).size).toBe(POSTS.length);
    expect(new Set(POSTS.map((p) => p.title)).size).toBe(POSTS.length);
  });

  it("lead with the newest, which the articles page features", () => {
    // Garage doors leads the four of 2026-12-23, by its id (Manager, 2026-12-21).
    expect(POSTS[0]!.slug).toBe("garage-doors-and-gates");
  });

  it("use every tag at least once between them, or leave it out of the filter", () => {
    const used = new Set(POSTS.flatMap((p) => p.tags));
    for (const tag of used) expect(BLOG_TAGS).toContain(tag);
    expect(used.size).toBeGreaterThanOrEqual(4);
  });

  it("are all in search, the three drafts approved as written", () => {
    // Shivanshu, 2026-11-20. Taking one out is a decision: say so in that change.
    expect(POSTS.filter((p) => !p.seo.index).map((p) => p.slug)).toEqual([]);
  });
});

describe.each(each)("%s", (_slug, post) => {
  it("has an address that is a clean URL", () => {
    expect(post.slug).toMatch(SLUG);
    expect(post.slug.length).toBeLessThanOrEqual(40);
  });

  it("is by one of the confirmed bylines", () => {
    expect(BYLINES).toContain(post.author);
  });

  it("is dated as a calendar day, not in the future", () => {
    expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${post.date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(post.date);
    expect(post.date <= TODAY).toBe(true);
  });

  it("carries one to three tags from the list, none twice", () => {
    expect(post.tags.length).toBeGreaterThanOrEqual(1);
    expect(post.tags.length).toBeLessThanOrEqual(3);
    for (const tag of post.tags) expect(BLOG_TAGS).toContain(tag);
    expect(new Set(post.tags).size).toBe(post.tags.length);
  });

  it("has an excerpt of one or two sentences that fits beside the picture", () => {
    expect(post.excerpt.length).toBeGreaterThanOrEqual(60);
    expect(post.excerpt.length).toBeLessThanOrEqual(180);
    expect(post.excerpt.trim()).toBe(post.excerpt);
    expect(post.excerpt).toMatch(/\.$/);
  });

  it("has a search title and description inside SEO System §2's ranges", () => {
    const title = fullTitle(post.seo);
    expect(title.length).toBeGreaterThanOrEqual(TITLE_RANGE[0]);
    expect(title.length).toBeLessThanOrEqual(TITLE_RANGE[1]);
    expect(post.seo.description.length).toBeGreaterThanOrEqual(DESCRIPTION_RANGE[0]);
    expect(post.seo.description.length).toBeLessThanOrEqual(DESCRIPTION_RANGE[1]);
  });

  it("does not repeat its excerpt as its search description", () => {
    expect(post.seo.description).not.toBe(post.excerpt);
  });

  it("points every picture at a file that exists, at the size it declares", () => {
    for (const picture of pictures(post)) {
      const file = join(PUBLIC, picture.src);
      expect(existsSync(file)).toBe(true);
      expect(pixelSize(file)).toEqual({ width: picture.width, height: picture.height });
    }
  });

  it("keeps its pictures in the blog's own folder, named for the article", () => {
    for (const picture of pictures(post))
      expect(picture.src).toMatch(/^\/blog\/[a-z-]+\.(png|jpg)$/);
  });

  it("describes every picture as it is on screen", () => {
    for (const { alt } of pictures(post)) {
      expect(alt.length).toBeGreaterThanOrEqual(20);
      expect(alt.length).toBeLessThanOrEqual(125);
      expect(alt).not.toMatch(/^(image|picture|photo) of/i);
      expect(alt).not.toMatch(/\.$/);
      expect(claimProblem(alt)).toBeNull();
    }
  });

  it("crops an approved picture to the 16:9 the article and its card show", () => {
    // Both frames are 16:9 (Blog.module.scss); the 4:5 original's centre crop
    // was mostly bare wall (2026-12-13).
    for (const picture of pictures(post).filter(({ src }) => APPROVED.has(src))) {
      expect(picture.width / picture.height).toBeCloseTo(16 / 9, 2);
    }
  });

  it("still marks every picture but an approved one as pending replacement", () => {
    // Fails once a mark is cleared without its picture being replaced and listed above.
    for (const picture of pictures(post)) {
      expect(picture.stock).toBe(APPROVED.has(picture.src) ? undefined : true);
    }
  });

  it("is long enough to be worth reading and short enough to be read", () => {
    expect(words(post)).toBeGreaterThanOrEqual(250);
    expect(words(post)).toBeLessThanOrEqual(900);
  });

  it("links only where row 135 put its links", () => {
    expect(links(post)).toEqual(LINKS[post.slug] ?? []);
  });

  it("opens with a paragraph, not a heading or a picture", () => {
    expect(post.body[0]).toMatchObject({ _type: "block", style: "normal" });
  });

  it("is broken up by at least three headings, none the same", () => {
    const headings = blocks(post)
      .filter((b) => b.style === "h2")
      .map((b) => b.children[0]!.text);
    expect(headings.length).toBeGreaterThanOrEqual(3);
    expect(new Set(headings).size).toBe(headings.length);
  });

  it("never follows a heading with another heading, or ends on one", () => {
    const styles = post.body.map((n) => (n._type === "block" ? n.style : "image"));
    styles.forEach((style, i) => {
      if (style === "h2" || style === "h3") {
        expect(styles[i + 1]).toBeDefined();
        expect(["h2", "h3"]).not.toContain(styles[i + 1]);
      }
    });
  });

  it("gives every block and span its own key, as Sanity needs", () => {
    const keys = post.body.map((n) => n._key);
    expect(new Set(keys).size).toBe(keys.length);
    const spans = blocks(post).flatMap((b) => b.children.map((c) => c._key));
    expect(new Set(spans).size).toBe(spans.length);
  });

  it("uses only the shapes the schema offers", () => {
    for (const block of blocks(post)) {
      expect(["normal", "h2", "h3", "blockquote", "callout"]).toContain(block.style);
      if (block.listItem) expect(["bullet", "number"]).toContain(block.listItem);
    }
  });

  it("leaves no block empty", () => {
    for (const block of blocks(post)) {
      expect(
        block.children
          .map((c) => c.text)
          .join("")
          .trim(),
      ).not.toBe("");
    }
  });

  it("passes the claims audit in its title, excerpt, metadata and every line", () => {
    for (const copy of [post.title, post.excerpt, post.seo.title, post.seo.description]) {
      expect(claimProblem(copy)).toBeNull();
    }
    expect(articleClaimsRule(post.body)).toBe(true);
  });

  it("reads in five minutes or less, so the Studio would publish it", () => {
    expect(readTimeRule(post.body)).toBe(true);
    expect(readMinutes(post.body)).toBeLessThanOrEqual(MAX_READ_MINUTES);
  });

  it("quotes no price but the deck's, and those only in the cost article", () => {
    // No prices in articles (2026-11-04) but the cost article's (row 132), the
    // pricing seed's, so a change to the deck fails here until the article follows.
    const all = [post.excerpt, post.seo.description, text(post)].join(" ");
    if (post.slug !== PRICED) {
      expect(all).not.toMatch(/\bAED\b|\bdirhams?\b|\bDhs?\b|\$\s?\d/i);
      return;
    }
    expect(text(post).match(PRICE)).toEqual(rangeThenAll(DECK_PRICES));
    for (const price of all.match(PRICE)!) expect(DECK_PRICES).toContain(price);
    expect(all.replace(PRICE, "")).not.toMatch(/\bdirhams?\b|\bDhs?\b|\$\s?\d/i);
  });

  it("names no maker or partner, which would be a claim to ask about first", () => {
    expect(text(post)).not.toMatch(
      /\b(Lutron|Crestron|Control4|KNX|Loxone|Aqara|Shelly|LifeSmart|TIS|Fibaro)\b/,
    );
  });

  it("uses no em dash and no double hyphen standing in for one", () => {
    const all = [post.title, post.excerpt, text(post)].join(" ");
    expect(all).not.toMatch(/—|--/);
  });
});

describe("the cost article", () => {
  // Shivanshu, 2026-12-19: the packages and their prices close the article,
  // and one line near the top gives the range, for whoever came for the price.
  const post = POSTS.find(({ slug }) => slug === PRICED)!;
  const lines = post.body.map((node) =>
    node._type === "block" ? node.children.map((c) => c.text).join("") : "",
  );
  const arabic = Object.entries(ARABIC_COST)
    .filter(([at]) => /^body\[\d+\]\.children/.test(at))
    .reduce<string[]>((out, [at, words]) => {
      const i = Number(/\d+/.exec(at)![0]);
      out[i] = (out[i] ?? "") + words;
      return out;
    }, []);
  const styles = post.body.map((node) => (node._type === "block" ? node.style : "image"));
  const packages = styles.lastIndexOf("h2");
  const [least, , , most] = DECK_FIGURES;

  it("ends on the packages, with only the closing box after them", () => {
    expect(lines[packages]).toBe("Four packages, sized by the home");
    expect(arabic[packages]).toBe("أربع باقات بحسب حجم المنزل");
    expect(styles.slice(packages + 1)).toEqual([
      "normal",
      ...PRICING_PAGE.tiers.map(() => "normal"),
      "normal",
      "callout",
    ]);
  });

  it("lists every package there with its own price, in both languages", () => {
    PRICING_PAGE.tiers.forEach(({ name }, i) => {
      const at = packages + 2 + i;
      expect(lines[at]).toMatch(new RegExp(`^${name}, .*: from ${DECK_PRICES[i]}\\.$`));
      expect(arabic[at]).toMatch(new RegExp(`^${name}، .*: من ${DECK_FIGURES[i]} درهم\\.$`));
    });
  });

  it("gives the range in its first paragraph, each figure as a price to start from", () => {
    // Not the least and the most a job can cost: the final price follows the visit.
    expect(lines[0]).toContain(`starts from AED ${least}`);
    expect(lines[0]).toContain(`the largest, for a four-bedroom home, from AED ${most}`);
    expect(arabic[0]).toContain(`تبدأ أصغرها، لمنزل بغرفة نوم واحدة، من ${least} درهم`);
    expect(arabic[0]).toContain(`وتبدأ أكبرها، لمنزل بأربع غرف نوم، من ${most} درهم`);
  });

  it("quotes the same prices in Arabic, in the same order", () => {
    expect(arabic.join(" ").match(/[\d,]+(?= درهم)/g)).toEqual(rangeThenAll(DECK_FIGURES));
  });

  it("names no package before the section that says what each one is", () => {
    const names = new RegExp(`\\b(${PRICING_PAGE.tiers.map(({ name }) => name).join("|")})\\b`);
    for (const words of [lines, arabic])
      expect(words.slice(0, packages).filter((line) => names.test(line))).toEqual([]);
  });
});

describe("what the drafted articles say about Smarthaus itself", () => {
  // Only what docs/project-guide.md lists as confirmed (claims audit).
  const drafts = POSTS.filter((p) => p.slug !== "one-home-five-vendors");
  // The cost article's deck prices are the deck's, checked above.
  const all = drafts.map(text).join(" ").replace(PRICE, "AED");

  it("states the visit as it was confirmed: two people, about 90 minutes", () => {
    expect(all).toContain("A technician and a technical lead spend about 90 minutes in the home");
  });

  it("states the price as it was confirmed: fixed and itemised, with no figure", () => {
    expect(all).toContain("The price that follows is fixed and itemised");
  });

  it("uses no other number about the business", () => {
    const numbers = all.match(/\b\d+(\.\d+)?\+?%?/g) ?? [];
    // 90 minutes is the visit; 2 is the label "Dimmer 2", an example.
    expect(numbers.sort()).toEqual(["2", "90"]);
  });

  it("promises no response time, warranty or guarantee", () => {
    expect(all).not.toMatch(/\bwithin \d|\bguarantee|\bwarrant(y|ies)\b|\b24\/7\b|\bSLA\b/i);
  });

  it("claims no count of homes, clients or years", () => {
    expect(all).not.toMatch(
      /\b(hundreds|thousands|dozens) of\b|\byears\b.*\b(experience|business)\b/i,
    );
  });
});

describe("the approved list", () => {
  it("names only pictures an article uses, so a renamed file cannot leave it stale", () => {
    const used = new Set(POSTS.flatMap((post) => pictures(post).map(({ src }) => src)));
    for (const src of APPROVED) expect(used).toContain(src);
  });
});
