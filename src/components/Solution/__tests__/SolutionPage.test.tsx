import { screen, within } from "@testing-library/react";
import { POSTS } from "../../../../sanity/seed/blog";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../../../../sanity/seed/solutions";
import { stubBrowser } from "../../../__tests__/helpers/browser";
import { renderServer } from "../../../__tests__/helpers/server";
import { altFor } from "../../../lib/picture-alt";
import { SOLUTION_PICTURE_SIZES } from "../../../lib/solution-picture";
import { getDoc, getDocs } from "../../../sanity/fetch";
import { FEATURE_COUNT, PROCESS_STEP_COUNT } from "../../../sanity/schema/solution";
import DRAWINGS from "../drawings.json";
import { PROCESS_DRAWINGS, SolutionPage } from "../SolutionPage";

/**
 * One solution's page (Figma 4903:4464), from the seed. jsdom draws no CSS,
 * so the grid's placing is styles.test.ts's and e2e/solutions.spec.ts's; what
 * is here is what each section says, in what order, and what the opening
 * looks for: the picture and the copy, marked.
 */

// The enquiry form imports the server action, which imports Resend, which
// wants a TextEncoder jsdom does not have. The action is not under test here.
jest.mock("../../../app/[lang]/contact/actions", () => ({
  submitEnquiry: jest.fn(),
  submitShortEnquiry: jest.fn(),
  submitHeroLead: jest.fn(),
}));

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

    it("each wear their icon, as decoration, at 28px: 4px under the design's 32", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const icons = features.querySelectorAll("svg.lucide");
      expect(icons).toHaveLength(FEATURE_COUNT);
      icons.forEach((icon, index) => {
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon).toHaveAttribute("width", "28");
        expect(icon).toHaveAttribute("height", "28");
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
      expect(box.firstElementChild!.tagName.toLowerCase()).toBe("svg");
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

    it("end on the dark box: its line, then its button to the contact page", async () => {
      await render();
      const features = section(CAMERAS.features.heading);
      const button = within(features).getByRole("link", { name: CAMERAS.features.ctaLabel });
      expect(button).toHaveAttribute("href", "/contact");
      const box = button.parentElement!;
      expect(box.firstElementChild).toHaveTextContent(CAMERAS.features.ctaText);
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

  // Shivanshu, 2026-11-16: visit, install, maintain, under the features.
  describe("the process", () => {
    const PROCESS = CAMERAS.process;

    it("is a section named by its h2, the line under it", async () => {
      await render();
      const heading = screen.getByRole("heading", { name: PROCESS.heading });
      expect(heading.tagName).toBe("H2");
      expect(heading.closest("section")).toHaveAttribute("aria-labelledby", heading.id);
      expect(heading.nextElementSibling).toHaveTextContent(PROCESS.subtext);
    });

    it("has nothing above its heading: no eyebrow", async () => {
      await render();
      const heading = screen.getByRole("heading", { name: PROCESS.heading });
      expect(heading.previousElementSibling).toBeNull();
      expect(heading.parentElement!.children).toHaveLength(2);
    });

    it(`is an ordered list of ${PROCESS_STEP_COUNT} steps, read in order`, async () => {
      await render();
      const list = within(section(PROCESS.heading)).getByRole("list");
      expect(list.tagName).toBe("OL");
      expect(within(list).getAllByRole("listitem")).toHaveLength(PROCESS_STEP_COUNT);
    });

    it("leaves the list its own role: an explicit one is redundant on an <ol>", async () => {
      await render();
      expect(section(PROCESS.heading).querySelector("ol")).not.toHaveAttribute("role");
    });

    it("titles each step with an h3, its line under it", async () => {
      await render();
      const titles = within(section(PROCESS.heading)).getAllByRole("heading", { level: 3 });
      expect(titles.map((h) => h.textContent)).toEqual(PROCESS.steps.map((step) => step.title));
      PROCESS.steps.forEach((step, index) => {
        expect(titles[index]!.nextElementSibling).toHaveTextContent(step.text);
      });
    });

    // Drawn inline, so their parts can move (Shivanshu, 2026-12-19): one
    // picture to a screen reader, named by its wrapper, its shapes hidden.
    it("draws each step's own drawing, in order, as one named picture", async () => {
      await render();
      const cards = within(section(PROCESS.heading)).getAllByRole("listitem");
      cards.forEach((card, index) => {
        const drawing = PROCESS_DRAWINGS[index]!;
        const picture = within(card).getByRole("img");
        expect(picture).toHaveAccessibleName(altFor(drawing));
        // Its own drawing: its first id, and every one of its moving parts.
        const svg = DRAWINGS[drawing];
        const id = /\bid='([^']+)'/.exec(svg)![1]!;
        expect(picture.querySelector(`svg [id="${id}"]`)).not.toBeNull();
        expect(picture.querySelectorAll("[data-part]")).toHaveLength(
          svg.match(/data-part='/g)!.length,
        );
      });
    });

    it("hides the drawing's own shapes, so a screen reader hears it once", async () => {
      await render();
      for (const svg of section(PROCESS.heading).querySelectorAll("svg")) {
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg).toHaveAttribute("focusable", "false");
        expect(svg.querySelector("title, desc")).toBeNull();
        expect(svg).not.toHaveAttribute("role");
      }
    });

    it("gives each drawing its size, so nothing moves as it arrives", async () => {
      await render();
      const drawings = section(PROCESS.heading).querySelectorAll("svg");
      expect(drawings).toHaveLength(PROCESS_STEP_COUNT);
      for (const svg of drawings) {
        expect(svg).toHaveAttribute("viewBox", "0 0 480 440");
        expect(svg).toHaveAttribute("width", "480");
        expect(svg).toHaveAttribute("height", "440");
      }
    });

    it("loads nothing for them: they are in the page, not fetched", async () => {
      await render();
      expect(section(PROCESS.heading).querySelectorAll("img")).toHaveLength(0);
    });

    it("sets the drawing first in each card and the words last, at its foot", async () => {
      await render();
      for (const card of within(section(PROCESS.heading)).getAllByRole("listitem")) {
        expect(card.children).toHaveLength(2);
        expect(card.firstElementChild).toHaveAttribute("role", "img");
        expect(card.lastElementChild!.querySelector("h3")).not.toBeNull();
      }
    });

    it("marks each card for its drawing's start, standing still until it is on screen", async () => {
      await render();
      for (const card of within(section(PROCESS.heading)).getAllByRole("listitem")) {
        expect(card).toHaveAttribute("data-motion", "");
      }
    });

    // A step's line shows only under a pointer, or under focus (Shivanshu,
    // 2026-12-19), so a keyboard reaches each card.
    it("puts each card in the tab order, in its place, so a keyboard shows its line", async () => {
      await render();
      for (const card of within(section(PROCESS.heading)).getAllByRole("listitem")) {
        expect(card).toHaveAttribute("tabindex", "0");
      }
    });

    // Shivanshu, 2026-12-19: the box that grew over the cards is gone, and the
    // cursor's dot no longer turns with it.
    it("turns no ground over under a pointer, on a card or a feature", async () => {
      await render();
      const features = section(CAMERAS.features.heading).querySelectorAll("h3");
      expect(features).toHaveLength(9);
      for (const card of [
        ...within(section(PROCESS.heading)).getAllByRole("listitem"),
        ...Array.from(features, (title) => title.parentElement!.parentElement!),
      ]) {
        expect(card).not.toHaveAttribute("data-ground");
      }
    });

    it("keeps each title's place with its own words, read once", async () => {
      await render();
      for (const title of within(section(PROCESS.heading)).getAllByRole("heading", { level: 3 })) {
        expect(title).toHaveAttribute("data-title", title.textContent);
      }
    });

    // Split so it can fade in letter by letter: whole once for a screen
    // reader, and the letters hidden from it.
    it("says each line once, and draws it a letter at a time", async () => {
      await render();
      const cards = within(section(PROCESS.heading)).getAllByRole("listitem");
      PROCESS.steps.forEach(({ text }, index) => {
        const line = cards[index]!.querySelector("h3 + p")!;
        const [read, drawn] = line.children;
        expect(line.children).toHaveLength(2);
        expect(read).toHaveClass("visually-hidden");
        expect(read!.textContent).toBe(text);
        expect(read).not.toHaveAttribute("aria-hidden");
        expect(drawn).toHaveAttribute("aria-hidden", "true");
        expect(drawn!.textContent).toBe(text);
        expect(Array.from(drawn!.children, (letter) => letter.textContent)).toEqual([...text]);
      });
    });

    it("draws an Arabic line a word at a time, since its letters join", async () => {
      const { lang } = jest.requireMock<{ lang: jest.Mock }>("next/root-params");
      lang.mockResolvedValue("ar");
      try {
        await render();
        const lines = document.querySelectorAll("ol h3 + p");
        expect(lines).toHaveLength(PROCESS_STEP_COUNT);
        for (const line of lines) {
          const [read, drawn] = line.children;
          const words = Array.from(drawn!.children, (word) => word.textContent);
          expect(words).toEqual(read!.textContent!.split(" "));
          expect(words.length).toBeGreaterThan(5);
          expect(drawn!.textContent).toBe(read!.textContent);
        }
      } finally {
        lang.mockResolvedValue("en");
      }
    });

    it("links nowhere and asks for nothing: the dark box above already does", async () => {
      await render();
      expect(within(section(PROCESS.heading)).queryAllByRole("link")).toEqual([]);
    });
  });

  describe("the process's drawings", () => {
    it(`are ${PROCESS_STEP_COUNT}, one per step`, () => {
      expect(PROCESS_DRAWINGS).toHaveLength(PROCESS_STEP_COUNT);
    });

    it("are numbered in the order they are drawn", () => {
      PROCESS_DRAWINGS.forEach((file, index) => {
        expect(file).toMatch(new RegExp(`^0${index + 1}-[a-z]+\\.svg$`));
      });
    });

    // The parts each drawing moves (Shivanshu, 2026-12-19: more of them,
    // and as the step does), each with its rule in Solution.module.scss.
    const PARTS: Record<(typeof PROCESS_DRAWINGS)[number], string[]> = {
      "01-inspect.svg": ["scan", "ping", "march", "measure", "drop", "beacon", "plan", "blink"],
      "02-install.svg": ["floors", "current", "beacon", "ping", "blink", "drop", "guide"],
      "03-maintain.svg": ["badge", "tick", "drop", "beacon", "ping", "chase"],
    };
    const svgOf = (file: (typeof PROCESS_DRAWINGS)[number]) => DRAWINGS[file];

    it("draws exactly the three, and nothing else", () => {
      expect(Object.keys(DRAWINGS)).toEqual([...PROCESS_DRAWINGS]);
    });

    it.each(PROCESS_DRAWINGS)("%s is drawn at the 480 by 440 the page reserves", (file) => {
      expect(svgOf(file)).toMatch(/^<svg[^>]*\bviewBox='0 0 480 440'/);
      expect(svgOf(file)).toMatch(/<\/svg>$/);
    });

    it.each(PROCESS_DRAWINGS)("%s carries no script and loads nothing", (file) => {
      expect(svgOf(file)).not.toMatch(
        /<script|<foreignObject|\bon[a-z]+=|href='http|href="http|<image\b|<style/i,
      );
    });

    it.each(PROCESS_DRAWINGS)("%s moves the parts it draws, and only those", (file) => {
      const marked = new Set([...svgOf(file).matchAll(/data-part='([a-z]+)'/g)].map((m) => m[1]));
      expect([...marked].sort()).toEqual([...PARTS[file]].sort());
    });

    // The ripples, the current and the ring's light are copies only an
    // animation shows: drawn still, the drawing is exactly as it was.
    it.each(PROCESS_DRAWINGS)("%s shows nothing extra while it stands still", (file) => {
      const copies = [
        ...svgOf(file).matchAll(/<[a-z]+ [^>]*data-part='(?:ping|current|chase)'[^>]*>/g),
      ];
      expect(copies.length).toBeGreaterThan(0);
      for (const [copy] of copies) expect(copy).toMatch(/ opacity='0'/);
    });

    it("never gives two drawings the same id, since all three are in one page", () => {
      const ids = PROCESS_DRAWINGS.flatMap((file) =>
        [...svgOf(file).matchAll(/\bid='([^']+)'/g)].map((m) => m[1]),
      );
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("quotes every attribute singly, so the JSON holds it unescaped", () => {
      for (const file of PROCESS_DRAWINGS) expect(svgOf(file)).not.toContain('"');
    });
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

  describe("the enquiry", () => {
    it("follows the questions, under the page's own heading", async () => {
      await render();
      const heading = screen.getByRole("heading", { name: CAMERAS.enquiry.title });
      expect(heading.tagName).toBe("H2");
      expect(screen.getByText(CAMERAS.enquiry.standfirst)).toBeInTheDocument();
    });

    it("is the short form", async () => {
      await render();
      const form = section(CAMERAS.enquiry.title).querySelector("form")!;
      expect(within(form).getByLabelText("Name")).toBeInTheDocument();
      expect(within(form).getByLabelText("Email")).toBeInTheDocument();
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
  it("reads hero, works with, features, process, questions, enquiry, articles, in that order", async () => {
    await render();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      CAMERAS.worksWith.heading,
      CAMERAS.features.heading,
      CAMERAS.process.heading,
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
  it("reads its own hero, works with, features, process, questions, enquiry and articles, in that order", async () => {
    await draw();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(page.title);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      page.worksWith.heading,
      page.features.heading,
      page.process.heading,
      page.faqHeading,
      page.enquiry.title,
      page.articlesHeading,
    ]);
  });

  it("draws its nine features, each under its own Lucide icon at 28px", async () => {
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
      expect(icon).toHaveAttribute("width", "28");
    });
  });

  it("draws its own features' picture and dark box", async () => {
    await draw();
    const features = section(page.features.heading);
    const picture = features.querySelector("img")!;
    expect(decodeURIComponent(picture.getAttribute("src")!)).toContain(page.features.image.src);
    const button = within(features).getByRole("link", { name: page.features.ctaLabel });
    expect(button).toHaveAttribute("href", "/contact");
    expect(button.parentElement).toHaveTextContent(page.features.ctaText);
  });

  it("draws its own process: each step's title over its line, under its drawing", async () => {
    await draw();
    const steps = within(section(page.process.heading)).getAllByRole("listitem");
    expect(steps).toHaveLength(PROCESS_STEP_COUNT);
    steps.forEach((step, index) => {
      expect(step.querySelector("h3")).toHaveTextContent(page.process.steps[index]!.title);
      expect(step).toHaveTextContent(page.process.steps[index]!.text);
      expect(within(step).getByRole("img")).toHaveAccessibleName(altFor(PROCESS_DRAWINGS[index]!));
    });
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
