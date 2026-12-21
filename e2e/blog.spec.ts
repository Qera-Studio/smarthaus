import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { ONE_ROW_MIN_PX, THREE_MIN_PX } from "../src/components/Blog/one-row";

/**
 * The blog (2026-11-14): the articles page, with its search and tag filter,
 * and one article with the three to read next. Read from the ci dataset,
 * which holds the same articles as the seed.
 */

const ARTICLE = "/blog/one-home-five-vendors";
const ARTICLE_TITLE = "One home, five vendors: the hidden cost of a piecemeal smart home";
const VILLA = "Fitting a smart home into a villa you already live in";
const COST = "What home automation costs in Dubai";
const ROOM = "Room control systems: how a villa works one room at a time";
const GARAGE = "Automatic garage doors and gates: what to check before you connect them";
const INSTALLATION = "What actually happens on installation day";
const WALL = "Why the best smart homes still have something on the wall";
const WIFI = "Wi-Fi isn’t enough: the network your smart home really runs on";
// The first four share a date, so they go by document id (src/sanity/fetch.ts).
const ALL = [GARAGE, COST, ROOM, VILLA, INSTALLATION, ARTICLE_TITLE, WALL, WIFI];

// The cost and existing villa articles have links in their text; arabic.spec.ts
// checks the cost article's Arabic twin.
for (const route of [
  "/blog",
  ARTICLE,
  "/blog/installation-day",
  "/blog/home-automation-cost-dubai",
  "/blog/smart-home-in-an-existing-villa",
]) {
  test.describe(route, () => {
    test("responds 200 with exactly one h1", async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
    });

    test("passes axe accessibility checks", async ({ page }) => {
      await page.goto(route);
      await expectAccessible(page);
    });

    test("fits the screen without scrolling sideways", async ({ page }) => {
      await page.goto(route);
      await expectNoHorizontalOverflow(page);
    });

    test("uses no em dash", async ({ page }) => {
      await page.goto(route);
      await expectNoEmDash(page.locator("main"));
    });
  });
}

test.describe("the articles page", () => {
  const titles = (page: import("./fixtures").Page) =>
    page.locator("[data-blog-index] h2").allInnerTexts();

  test("lists every article, newest first, the newest as the wide panel", async ({ page }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1, name: "Articles" })).toBeVisible();
    expect(await titles(page)).toEqual(ALL);
    await expect(page.locator("article[data-featured]")).toContainText(GARAGE);
  });

  test("searches titles and tags as you type", async ({ page }) => {
    await page.goto("/blog");
    await expectHydrated(page);
    const search = page.getByRole("searchbox", { name: "Search articles by title or tag" });
    await search.fill("network");
    await expect.poll(() => titles(page)).toEqual([WIFI]);
    await expect(page.getByRole("status").filter({ hasText: "found" })).toHaveText(
      "1 article found",
    );
    await expect(page.locator("article[data-featured]")).toHaveCount(0);
    await search.fill("");
    await expect.poll(() => titles(page)).toEqual(ALL);
    await expect(page.locator("article[data-featured]")).toHaveCount(1);
  });

  test("filters by tag", async ({ page }) => {
    await page.goto("/blog");
    await expectHydrated(page);
    await page.getByRole("combobox", { name: "Filter by tag" }).selectOption("Design");
    await expect.poll(() => titles(page)).toEqual([WALL]);
  });

  test("offers a way back when nothing matches", async ({ page }) => {
    await page.goto("/blog");
    await expectHydrated(page);
    await page.getByRole("searchbox", { name: "Search articles by title or tag" }).fill("zzz");
    await expect(page.getByText("No articles match that.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Clear the search" }).click();
    await expect.poll(() => titles(page)).toEqual(ALL);
  });

  test("opens an article from its card", async ({ page }) => {
    await page.goto("/blog");
    await page.getByRole("link", { name: ARTICLE_TITLE }).click();
    await expect(page).toHaveURL(ARTICLE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTICLE_TITLE);
  });

  // Shivanshu, 2026-12-19: under a pointer the arrow leaves its square through
  // the top corner it points at while another comes in from the opposite one,
  // and nothing else on the card moves: no picture growing, no underline, no
  // arrow nudged along. In Arabic it points, and goes, the other way.
  for (const path of ["/blog", "/ar/blog"]) {
    test(`swaps the arrow through its square under a pointer, and nothing else: ${path}`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "hover is a mouse concern");
      await withConsentDecided(page);
      await page.goto(path);
      const toEnd = path === "/blog" ? 1 : -1;
      const card = page.locator("[data-blog-index] article").last();
      await card.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      const look = () =>
        card.evaluate((el) => ({
          picture: getComputedStyle(el.querySelector("img")!).scale,
          pictureTransform: getComputedStyle(el.querySelector("img")!).transform,
          underline: [el, ...el.querySelectorAll("h2, h3, a, span")].map(
            (part) => getComputedStyle(part).textDecorationLine,
          ),
        }));
      const square = card.locator("p > span[aria-hidden]").last();
      /** Where each arrow stands, in squares: 0 0 is home. */
      const arrows = () =>
        square.evaluate((el) =>
          ["::before", "::after"].map((which) => {
            const style = getComputedStyle(el, which);
            const [x = "0", y = "0"] = style.translate === "none" ? [] : style.translate.split(" ");
            return [parseFloat(x) / 100, parseFloat(y) / 100];
          }),
        );
      const still = await look();
      expect(await arrows()).toEqual([
        [0, 0],
        [-toEnd, 1],
      ]);
      await expect(square).toHaveCSS("overflow", "clip");
      const at = (await square.boundingBox())!;

      await page.evaluate(() => {
        document.addEventListener("transitionrun", () => {
          for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.pause();
        });
      });
      await card.hover();
      // Held, then stepped through: on the diagonal at every moment, the two a
      // square apart, so the new one follows straight behind the old.
      const steps = await square.evaluate((el) => {
        const moves = el
          .getAnimations({ subtree: true })
          .filter((a): a is CSSTransition => a instanceof CSSTransition);
        const place = (which: string) => {
          const [x = "0", y = "0"] = getComputedStyle(el, which).translate.split(" ");
          return [parseFloat(x) / 100, parseFloat(y || "0") / 100];
        };
        return [0, 50, 100, 150, 200, 300, 400, 1_000].map((time) => {
          for (const move of moves) move.currentTime = time;
          return [place("::before"), place("::after")];
        });
      });
      for (const [out, into] of steps) {
        expect(out![0]! * toEnd).toBeCloseTo(-out![1]!, 2);
        expect(into![0]! * toEnd).toBeCloseTo(-into![1]!, 2);
        expect(out![1]! - into![1]!).toBeCloseTo(-1, 2);
      }
      expect(steps.at(-1)).toEqual([
        [toEnd, -1],
        [0, 0],
      ]);
      expect(await look()).toEqual(still);
      expect(await square.boundingBox()).toEqual(at);
    });
  }

  test("lists every article without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/blog");
    expect(await titles(page)).toEqual(ALL);
    await context.close();
  });
});

test.describe("an article", () => {
  test("says who wrote it, about what, and when", async ({ page }) => {
    await page.goto(ARTICLE);
    const meta = page.locator("dl");
    await expect(meta).toContainText("Sunil Pareek");
    await expect(meta).toContainText("Planning");
    await expect(meta).toContainText("5 November 2026");
  });

  test("draws its main picture through our own image optimiser", async ({ page }) => {
    await page.goto(ARTICLE);
    const hero = page.locator("article img").first();
    await expect(hero).toHaveAttribute("fetchpriority", "high");
    expect(await hero.getAttribute("src")).toMatch(/^\/_next\/image\?url=/);
  });

  // Shivanshu, 2026-12-18, checklist row 125: the text ran 68ch, short of the
  // picture above it. Every article, in both languages.
  test("runs its text the width of its picture and title, in both languages", async ({ page }) => {
    const slugs = [
      "one-home-five-vendors",
      "installation-day",
      "something-on-the-wall",
      "wifi-is-not-enough",
      "room-control-systems",
      "garage-doors-and-gates",
      "home-automation-cost-dubai",
      "smart-home-in-an-existing-villa",
    ];
    for (const lang of ["", "/ar"]) {
      for (const slug of slugs) {
        await page.goto(`${lang}/blog/${slug}`);
        const edges = await page.locator("[data-blog-article] > article").evaluate((article) =>
          [article.querySelector("h1")!, article.children[2]!, article.lastElementChild!].map(
            (box) => {
              const { left, right } = box.getBoundingClientRect();
              return [Math.round(left), Math.round(right)];
            },
          ),
        );
        const [title, picture, text] = edges;
        expect(text, `${lang}/blog/${slug}`).toEqual(picture);
        expect(title, `${lang}/blog/${slug}`).toEqual(picture);
      }
    }
  });

  test("goes back to the articles page", async ({ page }) => {
    await page.goto(ARTICLE);
    await page.getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL("/blog");
  });

  test("offers the three others to read next, and opens one", async ({ page }) => {
    await page.goto(ARTICLE);
    const related = page.getByRole("region", { name: "Related articles" });
    await expect(related.getByRole("listitem")).toHaveCount(3);
    await expect(related.getByRole("link", { name: ARTICLE_TITLE })).toHaveCount(0);
    await related.getByRole("link", { name: ROOM }).click();
    await expect(page).toHaveURL("/blog/room-control-systems");
  });

  test("answers an address that is no article's with a 404", async ({ page }) => {
    const response = await page.goto("/blog/no-such-article");
    expect(response?.status()).toBe(404);
  });
});

test.describe("what an article tells crawlers", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "Desktop Chrome", "the head is identical on every device");
  });

  test("an article in search is shared as an article, with its own picture", async ({ page }) => {
    await page.goto(ARTICLE);
    const head = page.locator("head");
    await expect(head.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await expect(head.locator('meta[property="og:image"]')).toHaveCount(1);
    expect(await head.locator('meta[property="og:image"]').getAttribute("content")).toMatch(
      /^https:\/\/cdn\.sanity\.io\/images\/.+\?w=1200&h=630&fit=crop&auto=format$/,
    );
    await expect(head.locator('meta[name="robots"]')).toHaveAttribute("content", /^index, follow/);
    const graph = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.flatMap(
          (el) => (JSON.parse(el.textContent ?? "{}")["@graph"] ?? []) as { "@type": string }[],
        ),
      );
    expect(graph.map((n) => n["@type"])).toContain("BlogPosting");
  });

  test("a reviewed draft is in search and described as an article", async ({ page }) => {
    // Approved as written (2026-11-19), in search since 2026-11-20.
    await page.goto("/blog/installation-day");
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      "content",
      /^index, follow/,
    );
    const types = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.flatMap(
          (el) => (JSON.parse(el.textContent ?? "{}")["@graph"] ?? []) as { "@type": string }[],
        ),
      );
    expect(types.map((n) => n["@type"])).toContain("BlogPosting");
  });

  test("the sitemap lists the articles page and every article", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("<loc>https://smarthaus.ae/blog</loc>");
    expect(xml).toContain(`<loc>https://smarthaus.ae${ARTICLE}</loc>`);
    expect(xml).toContain("<loc>https://smarthaus.ae/blog/installation-day</loc>");
  });
});

// 2026-11-14, Shivanshu's review of the first build.
test.describe("the review's fixes", () => {
  test("Back starts where the nav's logo does, from lg", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1024, "below lg the nav is the bottom bar");
    await page.goto(ARTICLE);
    // The wordmark the bar shows; the header also holds the dome alone,
    // hidden at rest, at the same place.
    const logo = (await page
      .getByRole("banner")
      .getByRole("link", { name: "Smarthaus, home" })
      .boundingBox())!;
    const back = (await page.getByRole("link", { name: "Back" }).boundingBox())!;
    expect(Math.abs(back.x - logo.x)).toBeLessThanOrEqual(2);
  });

  test("Back stays inside the screen, at the page's gutter, on a phone", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, "a phone's gutter");
    await page.goto(ARTICLE);
    const back = (await page.getByRole("link", { name: "Back" }).boundingBox())!;
    const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(back.x).toBeGreaterThan(0);
    expect(Math.abs(back.x - title.x)).toBeLessThanOrEqual(1);
  });

  test("sets the details 4px under the design: 12px labels and tags, 16px values", async ({
    page,
  }) => {
    await page.goto(ARTICLE);
    const size = (selector: string) =>
      page
        .locator(`article dl ${selector}`)
        .first()
        .evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size("dt")).toBe("12px");
    expect(await size("dd")).toBe("16px");
    expect(await size("time")).toBe("16px");
    expect(await size("li")).toBe("12px");
  });

  test("the search is a line under its words, with a button on the line", async ({
    page,
    hasTouch,
  }) => {
    await page.goto("/blog");
    const search = page.getByRole("searchbox", { name: "Search articles by title or tag" });
    const line = search.locator("..");
    await expect(search).toHaveCSS("border-top-style", "none");
    await expect(line).toHaveCSS("border-bottom-style", "solid");
    await expect(line).toHaveCSS("border-top-style", "none");
    await expect(line).toHaveCSS("border-left-style", "none");
    await expect(line).toHaveCSS("border-right-style", "none");
    const button = page.getByRole("search").getByRole("button", { name: "Search" });
    const field = (await line.boundingBox())!;
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(field.x + field.width + 0.5);
    // A finger gets 44px; a mouse 32px, past the 24px it needs (2026-11-15).
    const target = hasTouch ? 44 : 32;
    expect(Math.round(box.width)).toBe(target);
    expect(Math.round(box.height)).toBe(target);
    await expect(search).toHaveCSS("font-size", hasTouch ? "16px" : "14px");
  });

  test("the search and the filter are one height, a size down under a mouse", async ({
    page,
    hasTouch,
  }) => {
    await page.goto("/blog");
    const search = page.getByRole("searchbox", { name: "Search articles by title or tag" });
    const select = page.getByRole("combobox", { name: "Filter by tag" });
    const target = hasTouch ? 44 : 32;
    expect(Math.round((await search.boundingBox())!.height)).toBe(target);
    expect(Math.round((await select.boundingBox())!.height)).toBe(target);
    await expect(select).toHaveCSS("font-size", hasTouch ? "16px" : "14px");
    const icon = await page
      .getByRole("search")
      .getByRole("button", { name: "Search" })
      .locator("span")
      .first()
      .boundingBox();
    expect(Math.round(icon!.width)).toBe(hasTouch ? 20 : 16);
  });

  test("the search button keeps the matches and puts the field down", async ({ page }) => {
    await page.goto("/blog");
    await expectHydrated(page);
    const search = page.getByRole("searchbox", { name: "Search articles by title or tag" });
    await search.fill("network");
    await expect.poll(() => page.locator("[data-blog-index] h2").allInnerTexts()).toEqual([WIFI]);
    await page.getByRole("search").getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL("/blog");
    await expect(search).not.toBeFocused();
    await expect(search).toHaveValue("network");
    expect(await page.locator("[data-blog-index] h2").allInnerTexts()).toEqual([WIFI]);
  });

  test("Enter in the search does not reload the page", async ({ page }) => {
    await page.goto("/blog");
    await expectHydrated(page);
    const search = page.getByRole("searchbox", { name: "Search articles by title or tag" });
    await search.fill("wall");
    await search.press("Enter");
    await expect(page).toHaveURL("/blog");
    await expect(search).toHaveValue("wall");
  });

  test("the filter draws its arrow inside its frame, a padding in from the end", async ({
    page,
    hasTouch,
  }) => {
    await page.goto("/blog");
    const select = page.getByRole("combobox", { name: "Filter by tag" });
    await expect(select).toHaveCSS("appearance", "none");
    await expect(select).toHaveCSS("padding-right", hasTouch ? "40px" : "32px");
    const frame = (await select.boundingBox())!;
    const arrow = await select.locator("..").evaluate((box) => {
      const after = getComputedStyle(box, "::after");
      return { right: after.right, width: after.width, mask: after.maskImage };
    });
    const wrapper = (await select.locator("..").boundingBox())!;
    expect(Math.abs(wrapper.x + wrapper.width - (frame.x + frame.width))).toBeLessThanOrEqual(0.5);
    expect(arrow).toMatchObject({ right: "12px", width: hasTouch ? "16px" : "12px" });
    expect(arrow.mask).toContain("/blog/chevron-down.svg");
  });

  test("the search's line and the filter's frame end level, side by side", async ({ page }) => {
    test.skip(
      (page.viewportSize()?.width ?? 0) < 768,
      "below md the filter wraps under the search",
    );
    await page.goto("/blog");
    const line = (await page
      .getByRole("searchbox", { name: "Search articles by title or tag" })
      .locator("..")
      .boundingBox())!;
    const frame = (await page.getByRole("combobox", { name: "Filter by tag" }).boundingBox())!;
    expect(frame.x).toBeGreaterThan(line.x + line.width);
    expect(Math.abs(line.y + line.height - (frame.y + frame.height))).toBeLessThanOrEqual(1);
  });

  test("the featured picture is fetched at once and first", async ({ page }) => {
    await page.goto("/blog");
    const img = page.locator("article[data-featured] img");
    await expect(img).toHaveAttribute("loading", "eager");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    await expect(page.locator('[data-blog-index] img[fetchpriority="high"]')).toHaveCount(1);
  });
});

/**
 * How long each article takes to read (Shivanshu, 2026-11-15): on its card,
 * beside the tag and the date wherever the card holds all three (2026-12-21),
 * under them on the narrowest, and in the article's details. 238 words a minute, rounded up; the
 * articles read in two to four minutes, and none may read longer than five.
 */
test.describe("the reading time", () => {
  const MINUTES: Record<string, number> = {
    [VILLA]: 4,
    [COST]: 3,
    [ROOM]: 3,
    [GARAGE]: 3,
    [INSTALLATION]: 2,
    [ARTICLE_TITLE]: 3,
    [WALL]: 2,
    [WIFI]: 2,
  };

  test("every card says it, in whole minutes, five at most", async ({ page }) => {
    await page.goto("/blog");
    for (const [title, minutes] of Object.entries(MINUTES)) {
      const card = page.locator("[data-blog-index] article").filter({ hasText: title });
      await expect(card).toContainText(`${minutes} min read`);
      expect(minutes).toBeLessThanOrEqual(5);
    }
  });

  // The three on one row wherever the card holds them (Shivanshu, 2026-12-21).
  // From ONE_ROW_MIN_PX the arrow is at the row's end; from THREE_MIN_PX it is
  // on a line of its own under them, at its end; and the narrowest cards keep
  // two lines, the reading time and the arrow under the tag and the date.
  // Nothing past the card's edge in any of them.
  const layout = (page: Page, min: number) =>
    page.locator("[data-blog-index] article").evaluateAll(
      (cards, { min, three }) =>
        cards.map((card) => {
          const box = (el: Element) => el.getBoundingClientRect();
          const text = card.lastElementChild!;
          const meta = text.lastElementChild!;
          const [tag, dot, date, dotRead, read, arrow] = Array.from(meta.children);
          const c = box(text);
          const middle = (el: Element) => box(el).top + box(el).height / 2;
          const level = (a: Element, b: Element) => Math.abs(middle(a) - middle(b)) <= 1.5;
          const rtl = getComputedStyle(card).direction === "rtl";
          return {
            band: c.width >= min ? "arrow beside" : c.width >= three ? "arrow under" : "two lines",
            dateBesideTag: level(tag!, date!),
            readBesideDate: level(date!, read!),
            arrowBesideRead: level(read!, arrow!),
            arrowUnder: box(arrow!).top >= box(read!).bottom - 1,
            arrowAtEnd:
              Math.abs(rtl ? box(arrow!).left - c.left : box(arrow!).right - c.right) <= 1,
            // What the three take side by side, by their own widths.
            fits:
              [tag, dot, date, dot, read].reduce((sum, el) => sum + box(el!).width, 0) <= c.width,
            // A dot with the reading time on the next line would hang at the line's end.
            dotDrawn: box(dotRead!).width > 0,
            inside: [tag, date, read, arrow].every(
              (el) => box(el!).left >= c.left - 0.5 && box(el!).right <= c.right + 0.5,
            ),
            oneLineEach: [tag, date, read].every((el) => box(el!).height <= 24),
          };
        }),
      { min, three: THREE_MIN_PX },
    );

  const expected = (row: Awaited<ReturnType<typeof layout>>[number]) => {
    const shared = {
      band: row.band,
      fits: row.fits,
      dateBesideTag: true,
      arrowAtEnd: true,
      inside: true,
      oneLineEach: true,
    };
    if (row.band === "arrow beside")
      return {
        ...shared,
        readBesideDate: true,
        arrowBesideRead: true,
        arrowUnder: false,
        dotDrawn: true,
      };
    if (row.band === "two lines")
      return {
        ...shared,
        readBesideDate: false,
        arrowBesideRead: true,
        arrowUnder: false,
        dotDrawn: false,
      };
    return {
      ...shared,
      readBesideDate: row.fits,
      dotDrawn: row.fits,
      arrowBesideRead: false,
      arrowUnder: true,
    };
  };

  for (const path of ["/blog", "/ar/blog"]) {
    const locale = path === "/ar/blog" ? "ar" : "en";

    test(`puts the tag, the date and the reading time on one row, on ${path}`, async ({ page }) => {
      await page.goto(path);
      const rows = await layout(page, ONE_ROW_MIN_PX[locale]);
      expect(rows).toHaveLength(ALL.length);
      for (const row of rows) expect(row).toEqual(expected(row));
      // Every article published today, on an iPhone and at the desktop's 1280.
      // They fit a 360px phone's card too, 298px of 312, but Linux's hinting
      // can take the difference.
      if (page.viewportSize()!.width >= 390)
        expect(rows.filter((row) => !row.readBesideDate)).toEqual([]);
      await expectNoHorizontalOverflow(page);
    });

    // The widest an editor can publish, and the narrowest phones: 320px keeps
    // the two lines, and a row too long for its card breaks before the reading
    // time, with no dot left at the line's end.
    test(`holds the widest row an editor can publish inside its card, on ${path}`, async ({
      page,
      isMobile,
    }) => {
      const widest =
        locale === "ar"
          ? ["الاستخدام اليومي", "24 أغسطس 2026", "قراءة في 4 دقائق"]
          : ["Everyday use", "28 September 2026", "4 min read"];
      await page.goto(path);
      const seen = new Set<string>();
      const every = async (what: string) => {
        for (const width of isMobile ? [320, 344, 360, 390, 402] : [1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          for (const row of await layout(page, ONE_ROW_MIN_PX[locale])) {
            expect(row, `${what} at ${width}px`).toEqual(expected(row));
            seen.add(row.band);
          }
          await expectNoHorizontalOverflow(page);
        }
      };
      await every("as published");
      await page.locator("[data-blog-index] article").evaluateAll((cards, words) => {
        for (const card of cards) {
          const [tag, , date, , read] = Array.from(
            card.lastElementChild!.lastElementChild!.children,
          );
          [tag, date, read].forEach((el, i) => (el!.textContent = words[i]!));
        }
      }, widest);
      await every("the widest");
      expect([...seen].sort()).toEqual(
        isMobile ? ["arrow under", "two lines"] : ["arrow beside", "arrow under", "two lines"],
      );
    });
  }

  test("is one row with its arrow at 1440, the arrow under at 1280, two lines at 1024", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the desktop's widths");
    await page.goto("/blog");
    for (const [width, band] of [
      [1440, "arrow beside"],
      [1280, "arrow under"],
      [1024, "two lines"],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const [featured, ...rest] = await layout(page, ONE_ROW_MIN_PX.en);
      // The featured card is wide at every one of them.
      expect(featured!.band).toBe("arrow beside");
      expect(new Set(rest.map((row) => row.band))).toEqual(new Set([band]));
    }
  });

  // Within each row of cards, a row being the cards whose tops lie within a
  // pixel of each other. The featured card stands alone in its row, and from
  // 2026-12-18 holds one line where the three across at 1280 hold two; until
  // then every card at 1280 happened to be one row, so all of them matched.
  test("every card's foot is the same height, so a row of cards lines up", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "one card a row on a phone: no row to line up");
    await page.goto("/blog");
    const cards = await page.locator("[data-blog-index] article").evaluateAll((all) =>
      all.map((card) => ({
        top: card.getBoundingClientRect().top,
        foot: Math.round(card.lastElementChild!.lastElementChild!.clientHeight),
      })),
    );
    const rows: (typeof cards)[] = [];
    for (const card of [...cards].sort((a, b) => a.top - b.top)) {
      const row = rows.at(-1);
      if (row && Math.abs(card.top - row[0]!.top) <= 1) row.push(card);
      else rows.push([card]);
    }
    expect(rows.some((row) => row.length > 1)).toBe(true);
    for (const row of rows) expect(new Set(row.map((card) => card.foot)).size).toBe(1);
  });

  test("the article's details end with it", async ({ page }) => {
    await page.goto(ARTICLE);
    const terms = await page.locator("main dl dt").allInnerTexts();
    expect(terms).toEqual(["by:", "tags:", "date:", "read:"]);
    await expect(page.locator("main dl dd").last()).toHaveText("3 min");
  });

  test("the article and its card agree", async ({ page }) => {
    for (const [title, minutes] of Object.entries(MINUTES)) {
      await page.goto("/blog");
      await page
        .locator("[data-blog-index] article")
        .filter({ hasText: title })
        .getByRole("link")
        .click();
      await expect(page.locator("main dl dd").last()).toHaveText(`${minutes} min`);
    }
  });
});
