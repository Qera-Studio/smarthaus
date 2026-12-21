import { screen, within } from "@testing-library/react";
import { POSTS } from "../../../../sanity/seed/blog";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../../../../sanity/seed/solutions";
import { stubBrowser } from "../../../__tests__/helpers/browser";
import { renderServer } from "../../../__tests__/helpers/server";
import { SOLUTION_PICTURE_SIZES } from "../../../lib/solution-picture";
import { getDoc, getDocs } from "../../../sanity/fetch";
import { FEATURE_COUNT } from "../../../sanity/schema/solution";
import { SolutionPage } from "../SolutionPage";

/**
 * One solution's page (Figma 4903:4464), from the seed. jsdom draws no CSS,
 * so the grid's placing is styles.test.ts's and e2e/solutions.spec.ts's; what
 * is here is what each section says, in what order, and what the opening
 * looks for: the picture and the copy, marked.
 */

const CAMERAS = SOLUTION_PAGES.cameras!;
const ITEM = SITE_SETTINGS.solutionsMenu.items.find((entry) => entry.id === "cameras")!;
const mockedGetDocs = getDocs as jest.MockedFunction<typeof getDocs>;
const mockedGetDoc = getDoc as jest.MockedFunction<typeof getDoc>;

const render = () => renderServer(<SolutionPage slug="cameras" />);

// The "Works with" ring asks for matchMedia and IntersectionObserver on mount.
beforeEach(() => {
  stubBrowser();
});

/** The section a heading names. */
const section = (name: string | RegExp) =>
  screen.getByRole("heading", { name }).closest("section")!;

afterEach(() => {
  const actual =
    jest.requireActual<typeof import("../../../../sanity/seed")>("../../../../sanity/seed");
  mockedGetDocs.mockImplementation(async (type: string) => actual.seedDocs(type) as never);
  mockedGetDoc.mockImplementation(async (id: string) => actual.seedDoc(id) as never);
});

describe("SolutionPage", () => {
  describe("the hero", () => {
    it("names the solution in the page's one h1, its line under it", async () => {
      await render();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      const h1 = screen.getByRole("heading", { level: 1 });
      expect(h1).toHaveTextContent(CAMERAS.title);
      expect(h1.nextElementSibling).toHaveTextContent(CAMERAS.lede);
    });

    it("is a section named by its h1", async () => {
      await render();
      const h1 = screen.getByRole("heading", { level: 1 });
      expect(h1.closest("section")).toHaveAttribute("aria-labelledby", h1.id);
    });

    it("draws the menu item's own picture, the one the menu grows into it", async () => {
      const { container } = await render();
      const img = container.querySelector("[data-solution-picture] img")!;
      expect(decodeURIComponent(img.getAttribute("src")!)).toContain(ITEM.image.src);
    });

    it("marks the picture with its solution's id, and the copy, for the opening", async () => {
      const { container } = await render();
      expect(container.querySelector('[data-solution-picture="cameras"]')).not.toBeNull();
      const copy = container.querySelector("[data-solution-copy]")!;
      expect(within(copy as HTMLElement).getByRole("heading", { level: 1 })).toBeInTheDocument();
    });

    it("asks for the picture at the sizes the menu warms it at", async () => {
      const { container } = await render();
      const img = container.querySelector("[data-solution-picture] img")!;
      expect(img).toHaveAttribute("sizes", SOLUTION_PICTURE_SIZES);
    });

    it("fetches it first: it is the page's largest paint", async () => {
      const { container } = await render();
      const img = container.querySelector("[data-solution-picture] img")!;
      expect(img).toHaveAttribute("fetchpriority", "high");
      expect(img).toHaveAttribute("loading", "eager");
    });

    it("describes it with the menu item's own alt", async () => {
      const { container } = await render();
      expect(ITEM.image.alt).toMatch(/\w{3}/);
      expect(container.querySelector("[data-solution-picture] img")).toHaveAttribute(
        "alt",
        ITEM.image.alt,
      );
    });

    it("carries no transition name of its own: the opening names it only while it runs", async () => {
      const { container } = await render();
      const picture = container.querySelector<HTMLElement>("[data-solution-picture]")!;
      expect(picture.style.viewTransitionName).toBe("");
    });
  });

  describe("the features", () => {
    it("open on their heading and the line under it", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      expect(within(features).getByText(CAMERAS.features.standfirst)).toBeInTheDocument();
    });

    it(`are ${FEATURE_COUNT}, each an h3 with its line`, async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const titles = within(features).getAllByRole("heading", { level: 3 });
      expect(titles.map((h) => h.textContent)).toEqual(
        CAMERAS.features.items.map((item) => item.title),
      );
      CAMERAS.features.items.forEach((item, index) => {
        expect(titles[index]!.nextElementSibling).toHaveTextContent(item.text);
      });
    });

    // Shivanshu, 2026-12-21: smaller, each in a frame of its own.
    it("each wear their icon, as decoration, at 20px in a frame of its own", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const icons = features.querySelectorAll("svg.lucide");
      expect(icons).toHaveLength(FEATURE_COUNT);
      icons.forEach((icon, index) => {
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon).toHaveAttribute("width", "20");
        expect(icon).toHaveAttribute("height", "20");
        expect(icon.parentElement).toHaveClass("icon");
        expect(icon.parentElement!.childElementCount).toBe(1);
        // The frame is the box's first child: the icon at its head.
        expect(icon.parentElement!.parentElement!.firstElementChild).toBe(icon.parentElement);
        expect(icon).toHaveClass(`lucide-${CAMERAS.features.items[index]!.icon}`);
      });
    });

    it("draw their icons in a fine line", async () => {
      await render();
      const icon = section(CAMERAS.features.heading).querySelector("svg.lucide")!;
      expect(icon).toHaveAttribute("stroke-width", "1.5");
    });

    it("set the icon above the words, which come last in each box", async () => {
      await render();
      const box = section(CAMERAS.features.heading)
        .querySelector("h3")!
        .closest("div")!.parentElement!;
      expect(box.firstElementChild!.querySelector("svg.lucide")).not.toBeNull();
      expect(box.lastElementChild!.querySelector("h3")).not.toBeNull();
    });

    it("sit round the picture, which says what it shows", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const picture = Array.from(features.querySelectorAll("img")).find((img) =>
        decodeURIComponent(img.getAttribute("src")!).includes(CAMERAS.features.image.src),
      )!;
      expect(CAMERAS.features.image.alt).toMatch(/\w{3}/);
      expect(picture).toHaveAttribute("alt", CAMERAS.features.image.alt);
    });

    // Shivanshu, 2026-12-21: the two take turns (TurningPictures).
    it("have a second picture under the first, asked for late, with its own words", async () => {
      await render();
      const second = CAMERAS.features.secondImage!;
      const [first, under, ...rest] = Array.from(
        section(CAMERAS.features.heading).querySelectorAll("img"),
      );
      expect(rest).toEqual([]);
      expect(first).toHaveAttribute("alt", CAMERAS.features.image.alt);
      expect(under).toHaveAttribute("alt", second.alt);
      expect(second.alt).not.toBe(CAMERAS.features.image.alt);
      expect(decodeURIComponent(under!.getAttribute("src")!)).toContain(second.src);
      expect(first).toHaveAttribute("data-top", "");
      expect(under).not.toHaveAttribute("data-top");
      expect(under).toHaveAttribute("loading", "lazy");
      // Asked for at one size, so the two are cropped from the same file width.
      expect(under).toHaveAttribute("sizes", first!.getAttribute("sizes"));
    });

    it("keep one still picture, and no button over it, where there is no second", async () => {
      const features = { ...CAMERAS.features, secondImage: undefined };
      const actual =
        jest.requireActual<typeof import("../../../../sanity/seed")>("../../../../sanity/seed");
      mockedGetDoc.mockImplementation(
        async (id: string) =>
          (id === "solution-cameras" ? { ...CAMERAS, features } : actual.seedDoc(id)) as never,
      );
      await render();
      const box = section(CAMERAS.features.heading);
      const pictures = box.querySelectorAll("img");
      expect(pictures).toHaveLength(1);
      expect(pictures[0]).toHaveAttribute("alt", features.image.alt);
      expect(within(box).queryByRole("button")).toBeNull();
    });

    it("end on the dark box: its line, then its button to the site-visit page", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const button = within(features).getByRole("link", { name: CAMERAS.features.ctaLabel });
      expect(button).toHaveAttribute("href", "/visit");
      const box = button.parentElement!.parentElement!;
      expect(box.firstElementChild).toHaveTextContent(CAMERAS.features.ctaText);
    });

    // Nothing on a solution page led to the packages but the menu (Shivanshu,
    // 2026-12-20): the second way on, quieter than the visit, and before it.
    it("offer the packages beside it, in outline, in the page's language", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const packages = within(features).getByRole("link", { name: "See the packages" });
      expect(packages).toHaveAttribute("href", "/packages");
      expect(packages).toHaveAttribute("data-variant", "outline");
      expect(packages.nextElementSibling).toBe(
        within(features).getByRole("link", { name: CAMERAS.features.ctaLabel }),
      );
    });

    it("draw the button light, as on any dark ground", async () => {
      await render();
      const button = within(section(CAMERAS.features.heading)).getByRole("link", {
        name: CAMERAS.features.ctaLabel,
      });
      expect(button).toHaveAttribute("data-variant", "inverse");
    });

    // On the black, joined to the Works With band (Shivanshu, 2026-12-19):
    // the section brings the light dot and ring, the dark box included.
    it("sit on the dark ground, which brings the cursor's light dot to the dark box", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      expect(features).toHaveAttribute("data-ground", "dark");
      const button = within(features).getByRole("link", { name: CAMERAS.features.ctaLabel });
      expect(button.parentElement).not.toHaveAttribute("data-ground");
    });

    // Shivanshu, 2026-12-21: a feature turns light under a pointer, and takes
    // the dark dot back while it is (globals.scss).
    it("mark each feature as turning light under a pointer, and nothing else", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const marked = features.querySelectorAll('[data-hover-ground="light"]');
      expect(marked).toHaveLength(FEATURE_COUNT);
      marked.forEach((box) => expect(box.querySelector("h3")).not.toBeNull());
    });

    it("put the picture and the box after the nine, so they read last", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const grid = features.querySelector("h3")!.closest("div")!.parentElement!.parentElement!;
      const kids = Array.from(grid.children);
      expect(kids).toHaveLength(FEATURE_COUNT + 2);
      expect(kids.slice(0, FEATURE_COUNT).every((kid) => kid.querySelector("h3"))).toBe(true);
      expect(kids[FEATURE_COUNT]!.querySelector("img")).not.toBeNull();
      expect(kids[FEATURE_COUNT + 1]!.querySelector("a")).not.toBeNull();
    });
  });

  // Shivanshu, 2026-12-20: the three process cards are the homepage's now
  // ("it has no use on the solution pages").
  it("goes from the features straight to the questions", async () => {
    const { container } = await render();
    const headings = within(container)
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(headings.indexOf(CAMERAS.faqHeading)).toBe(
      headings.indexOf(CAMERAS.features.heading) + 1,
    );
    expect(container.querySelector("[data-motion]")).toBeNull();
  });

  describe("the questions", () => {
    it("are a section under their own h2", async () => {
      await render();
      const faqs = section(CAMERAS.faqHeading);
      expect(screen.getByRole("heading", { name: CAMERAS.faqHeading }).tagName).toBe("H2");
      expect(faqs.querySelectorAll("details")).toHaveLength(CAMERAS.faqs.length);
    });

    it("ask each question, with its answer in the page whether open or not", async () => {
      await render();
      const faqs = section(CAMERAS.faqHeading);
      CAMERAS.faqs.forEach((entry) => {
        const details = faqs.querySelector(`details#${entry.id}`)!;
        expect(details.querySelector("summary")).toHaveTextContent(entry.question);
        expect(details).toHaveTextContent(entry.answer[0]!);
      });
    });

    it("open one at a time", async () => {
      await render();
      const names = Array.from(section(CAMERAS.faqHeading).querySelectorAll("details")).map((d) =>
        d.getAttribute("name"),
      );
      expect(new Set(names)).toEqual(new Set(["solution-faq"]));
    });

    // Shivanshu, 2026-12-19: the section had no way on to the FAQ page, then
    // an underlined link where every other action is a button.
    it("ends on a button to every question, after the answers, as About and Contact do", async () => {
      await render();
      const faqs = section(CAMERAS.faqHeading);
      const link = within(faqs).getByRole("link", { name: "All questions" });
      expect(link).toHaveAttribute("href", "/faq");
      expect(link).toHaveAttribute("data-variant", "solid");
      const last = Array.from(faqs.querySelectorAll("details")).at(-1)!;
      expect(last.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it("names that link in Arabic on an Arabic page", async () => {
      const { lang } = jest.requireMock<{ lang: jest.Mock }>("next/root-params");
      lang.mockResolvedValue("ar");
      try {
        await render();
        const faqs = screen.getAllByRole("region").find((r) => r.querySelector("details"))!;
        expect(within(faqs).getByRole("link", { name: "كل الأسئلة" })).toBeInTheDocument();
      } finally {
        lang.mockResolvedValue("en");
      }
    });
  });

  describe("the contact card", () => {
    it("follows the questions, under the page's own heading", async () => {
      await render();
      const heading = screen.getByRole("heading", { name: CAMERAS.enquiry.title });
      expect(heading.tagName).toBe("H2");
      expect(screen.getByText(CAMERAS.enquiry.standfirst)).toBeInTheDocument();
    });

    // Shivanshu, 2026-12-21: a card with two buttons, in place of the form.
    it("offers a site visit and contact, and no form", async () => {
      const { container } = await render();
      const links = within(section(CAMERAS.enquiry.title)).getAllByRole("link");
      expect(links.map((a) => a.getAttribute("href"))).toEqual(["/visit", "/contact"]);
      expect(container.querySelector("form")).toBeNull();
    });
  });

  describe("the articles", () => {
    it("show three, those with the page's tag first", async () => {
      await render();
      const related = section(CAMERAS.articlesHeading);
      const links = within(related).getAllByRole("link");
      expect(links).toHaveLength(3);
      const tagged = POSTS.filter((post) => post.tags.includes(CAMERAS.articlesTag));
      expect(tagged.length).toBeGreaterThan(0);
      expect(links[0]).toHaveAttribute("href", `/blog/${tagged[0]!.slug}`);
    });

    it("fill up with the newest others", async () => {
      await render();
      const links = within(section(CAMERAS.articlesHeading)).getAllByRole("link");
      const newest = [...POSTS].sort((a, b) => b.date.localeCompare(a.date));
      const carries = (post: (typeof POSTS)[number]) => post.tags.includes(CAMERAS.articlesTag);
      const expected = [...newest.filter(carries), ...newest.filter((post) => !carries(post))];
      expect(links.map((link) => link.getAttribute("href"))).toEqual(
        expected.slice(0, 3).map((post) => `/blog/${post.slug}`),
      );
    });

    it("are not there at all when there are none", async () => {
      mockedGetDocs.mockResolvedValue([]);
      await render();
      expect(screen.queryByRole("heading", { name: CAMERAS.articlesHeading })).toBeNull();
    });
  });

  // Works with went under the hero on 2026-11-16 (Shivanshu).
  it("reads hero, works with, features, questions, contact card, articles, in that order", async () => {
    await render();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      CAMERAS.worksWith.heading,
      CAMERAS.features.heading,
      CAMERAS.faqHeading,
      CAMERAS.enquiry.title,
      CAMERAS.articlesHeading,
    ]);
  });

  it("fails the build when its item has gone from the menu", async () => {
    const actual =
      jest.requireActual<typeof import("../../../../sanity/seed")>("../../../../sanity/seed");
    mockedGetDoc.mockImplementation(
      async (id: string) =>
        (id === "siteSettings"
          ? {
              ...SITE_SETTINGS,
              solutionsMenu: {
                ...SITE_SETTINGS.solutionsMenu,
                items: SITE_SETTINGS.solutionsMenu.items.filter((entry) => entry.id !== "cameras"),
              },
            }
          : actual.seedDoc(id)) as never,
    );
    await expect(render()).rejects.toThrow(/no item with that id in the Solutions menu/);
  });
});

/**
 * Every page, not only cameras (Shivanshu, 2026-11-15): one component draws
 * all eight, so what differs is the document. Each must draw its own nine
 * features with their icons, its picture, its dark box, its questions and
 * the same order of sections.
 */
describe.each(Object.entries(SOLUTION_PAGES))("SolutionPage: %s", (slug, page) => {
  const draw = () => renderServer(<SolutionPage slug={slug} />);

  // Works with went under the hero on 2026-11-16 (Shivanshu).
  it("reads its own hero, works with, features, questions, contact card and articles, in that order", async () => {
    await draw();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(page.title);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      page.worksWith.heading,
      page.features.heading,
      page.faqHeading,
      page.enquiry.title,
      page.articlesHeading,
    ]);
  });

  it("draws its nine features, each under its own Lucide icon at 20px", async () => {
    await draw();
    const features = section(page.features.heading);
    expect(
      within(features)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(page.features.items.map((item) => item.title));
    const icons = features.querySelectorAll("svg.lucide");
    expect(icons).toHaveLength(FEATURE_COUNT);
    icons.forEach((icon, index) => {
      expect(icon).toHaveClass(`lucide-${page.features.items[index]!.icon}`);
      expect(icon).toHaveAttribute("width", "20");
    });
  });

  it("draws its own features' picture and dark box", async () => {
    await draw();
    const features = section(page.features.heading);
    const picture = features.querySelector("img")!;
    expect(decodeURIComponent(picture.getAttribute("src")!)).toContain(page.features.image.src);
    const button = within(features).getByRole("link", { name: page.features.ctaLabel });
    expect(button).toHaveAttribute("href", "/visit");
    expect(button.parentElement!.parentElement).toHaveTextContent(page.features.ctaText);
  });

  it("lists its own questions", async () => {
    await draw();
    const questions = section(page.faqHeading).querySelectorAll("details summary");
    expect(Array.from(questions, (q) => q.textContent)).toEqual(
      page.faqs.map((entry) => entry.question),
    );
  });

  it("marks its picture and copy for the opening, by its own id", async () => {
    const { container } = await draw();
    expect(container.querySelector(`[data-solution-picture="${slug}"] img`)).not.toBeNull();
    expect(container.querySelector("[data-solution-copy] h1")).toHaveTextContent(page.title);
  });
});
