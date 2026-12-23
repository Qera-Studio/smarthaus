import type { Metadata } from "next";
import { screen, within } from "@testing-library/react";

import AboutPage, { generateMetadata } from "../page";
import { seedDoc } from "../../../../../sanity/seed";
import { ABOUT_PAGE } from "../../../../../sanity/seed/about-page";
import { DESCRIPTION_RANGE } from "../../../../lib/metadata";
import { altFor } from "../../../../lib/picture-alt";
import { renderServer } from "../../../../__tests__/helpers/server";
import { getDoc } from "../../../../sanity/fetch";

// The page's metadata is built from its document in Sanity; the seed stands in.
let metadata: Metadata;
beforeAll(async () => {
  metadata = await generateMetadata();
});

const ABOUT_FAQS = ABOUT_PAGE.faqs;
const APPROACH = ABOUT_PAGE.approach;
const MISSION = ABOUT_PAGE.mission;
const OPENING = ABOUT_PAGE.opening;
const VALUES = ABOUT_PAGE.values;
const VISION = ABOUT_PAGE.vision;

/**
 * /about is the page James & Emma read to decide whether the company is
 * real, so what fails silently here is structural: a heading out of order, a
 * value whose answer only exists once opened, a row that escapes the
 * one-at-a-time group, or the page sliding back to noindex.
 */

// The contact card has its own suites; here it is a marker, so that the
// headings counted below are the page's own.
jest.mock("../../../../components/ContactCard", () => ({
  ContactCard: () => <section data-testid="contact-card" aria-labelledby="contact-card" />,
}));

const values = () => document.querySelectorAll<HTMLDetailsElement>("[data-about-values] details");

describe("About page", () => {
  describe("structure", () => {
    it("opens on its own words: the one h1, and the line under it", async () => {
      // 2026-12-12: no longer "About Us" over a photograph of office towers.
      // 2026-12-19: Shivanshu's words, in place of the vision.
      const { container } = await renderServer(<AboutPage />);
      const h1s = screen.getAllByRole("heading", { level: 1 });
      expect(h1s).toHaveLength(1);
      expect(h1s[0]).toHaveTextContent(OPENING.lead);
      expect(h1s[0]!.nextElementSibling).toHaveTextContent(OPENING.body);
      // Shivanshu's picture, under the words and never above them (2026-12-21).
      const frame = container.querySelector("[data-about-hero] img")!.parentElement;
      expect(h1s[0]!.nextElementSibling!.nextElementSibling).toBe(frame);
      expect(container.querySelector("[data-about-hero]")!.lastElementChild).toBe(frame);
    });

    // The page's largest paint: asked for at once, and the only one that is.
    it("fetches the opening's picture first, and leaves every other for the scroll", async () => {
      const { container } = await renderServer(<AboutPage />);
      const [first, ...rest] = container.querySelectorAll("img");
      expect(first).toHaveAttribute("alt", OPENING.image!.alt);
      expect(first).toHaveAttribute("loading", "eager");
      expect(first).toHaveAttribute("fetchpriority", "high");
      expect(rest).toHaveLength(APPROACH.length + 1);
      for (const img of rest) {
        expect(img).toHaveAttribute("loading", "lazy");
        expect(img).not.toHaveAttribute("fetchpriority", "high");
      }
    });

    it("asks for the picture as wide as it is drawn: the upright crop's is twice the screen", async () => {
      const { container } = await renderServer(<AboutPage />);
      const sizes = container.querySelector("[data-about-hero] img")!.getAttribute("sizes")!;
      expect(sizes.split(", ")).toEqual([
        "(min-width: 90rem) 1440px",
        "(min-width: 48rem) 100vw",
        "200vw",
      ]);
      // 4:5 of the column, filled by a 16:9 picture.
      const { width, height } = OPENING.image!;
      expect((5 / 4) * (width / height)).toBeGreaterThan(2);
    });

    it("describes the picture in the page's own language", async () => {
      const inArabic = seedDoc("aboutPage", "ar") as typeof ABOUT_PAGE;
      expect(inArabic.opening.image).toEqual({ ...OPENING.image, alt: expect.any(String) });
      expect(inArabic.opening.image!.alt).toMatch(/\p{Script=Arabic}{3}/u);
    });

    // The Studio requires it; a dataset not given it yet still builds.
    it("opens on its words alone where the document has no picture yet", async () => {
      jest.mocked(getDoc).mockImplementation(async (id, locale) => {
        const doc = seedDoc(id, locale) as typeof ABOUT_PAGE;
        if (id !== "aboutPage") return doc;
        const { lead, body } = doc.opening;
        return { ...doc, opening: { lead, body } };
      });
      try {
        const { container } = await renderServer(<AboutPage />);
        const hero = container.querySelector("[data-about-hero]")!;
        expect(hero.querySelector("img")).toBeNull();
        expect(hero).toHaveTextContent(`${OPENING.lead}${OPENING.body}`);
        expect(container.querySelectorAll("img")).toHaveLength(APPROACH.length + 1);
      } finally {
        jest.mocked(getDoc).mockImplementation(async (id, locale) => seedDoc(id, locale));
      }
    });

    it("has the five sections as h2, in order", async () => {
      await renderServer(<AboutPage />);
      const h2s = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
      expect(h2s).toEqual([
        "How we work",
        "Mission",
        "Vision",
        "Values",
        "Frequently asked questions",
      ]);
    });

    it("names each section by its heading", async () => {
      await renderServer(<AboutPage />);
      for (const name of [OPENING.lead, "How we work", "Mission", "Vision", "Values"]) {
        expect(screen.getByRole("region", { name })).toBeInTheDocument();
      }
    });

    it("describes both photographs and every icon: no picture is decoration", async () => {
      const { container } = await renderServer(<AboutPage />);
      const alts = Array.from(container.querySelectorAll("img"), (img) => img.getAttribute("alt"));
      expect(alts).toEqual([
        OPENING.image!.alt,
        ...APPROACH.map((step) => altFor(step.icon)),
        ABOUT_PAGE.missionImage.alt,
      ]);
      for (const alt of alts) expect(alt).toMatch(/\w{3}/);
    });

    it("holds the mission and the vision in one dark ground, the photograph's", async () => {
      // One band, so the two float on one picture (Shivanshu, 2026-12-19).
      const { container } = await renderServer(<AboutPage />);
      const band = container.querySelector('[data-ground="dark"]')!;
      expect(band.querySelector("[data-about-mission-media] img")).not.toBeNull();
      for (const name of ["Mission", "Vision"]) {
        expect(screen.getByRole("region", { name }).parentElement).toBe(band);
      }
    });

    it("gives each photograph its parallax layer, the opening's its own picture", async () => {
      const { container } = await renderServer(<AboutPage />);
      const layers = Array.from(container.querySelectorAll("[data-parallax]"));
      expect(layers.map((el) => el.getAttribute("data-parallax"))).toEqual(["opening", "mission"]);
      expect(layers[0]!.tagName).toBe("IMG");
      expect(layers[1]!.querySelector("img")).not.toBeNull();
    });
  });

  describe("approach", () => {
    const cards = () =>
      within(screen.getByRole("region", { name: "How we work" })).getAllByRole("listitem");

    it("lists the six steps in order, each an h3 over its paragraph", async () => {
      await renderServer(<AboutPage />);
      expect(cards()).toHaveLength(APPROACH.length);
      cards().forEach((card, index) => {
        const step = APPROACH[index]!;
        expect(within(card).getByRole("heading", { level: 3 })).toHaveTextContent(step.title);
        expect(within(card).getByText(step.body).tagName).toBe("P");
      });
    });

    it("loads each icon lazily, at its 20px, so no page preloads it", async () => {
      // An eager <img> is a preload in the head; a page that prefetched
      // /about got those too, unused (2026-12-04).
      const { container } = await renderServer(<AboutPage />);
      const icons = [...container.querySelectorAll('[aria-labelledby="approach"] img')];
      expect(icons).toHaveLength(APPROACH.length);
      for (const icon of icons) {
        expect(icon).toHaveAttribute("loading", "lazy");
        expect(icon).toHaveAttribute("width", "20");
        expect(icon).toHaveAttribute("height", "20");
      }
    });

    it("draws each step's own icon from public/about/icons", async () => {
      const { container } = await renderServer(<AboutPage />);
      const icons = Array.from(container.querySelectorAll('[aria-labelledby="approach"] img')).map(
        (img) => img.getAttribute("src"),
      );
      expect(icons).toEqual(APPROACH.map((step) => `/about/icons/${step.icon}`));
    });

    it("sits between the hero and the mission", async () => {
      const { container } = await renderServer(<AboutPage />);
      const order = Array.from(container.querySelectorAll("section")).map((el) =>
        el.getAttribute("aria-labelledby"),
      );
      expect(order).toEqual([
        "about-title",
        "approach",
        "mission",
        "vision",
        "values",
        "contact-card",
        "about-faqs",
      ]);
    });
  });

  describe("mission and vision", () => {
    it.each([
      ["Mission", MISSION],
      ["Vision", VISION],
    ])("sets the %s's lead and body as two paragraphs", async (name, statement) => {
      await renderServer(<AboutPage />);
      const region = screen.getByRole("region", { name });
      const paragraphs = Array.from(region.querySelectorAll("p")).map((p) => p.textContent);
      expect(paragraphs).toEqual([statement.lead, statement.body]);
    });

    it("says the vision once: it no longer opens the page as well", async () => {
      await renderServer(<AboutPage />);
      expect(screen.getAllByText(VISION.lead)).toHaveLength(1);
      expect(screen.getAllByText(VISION.body)).toHaveLength(1);
    });
  });

  describe("values", () => {
    it("renders one row per value, in order", async () => {
      await renderServer(<AboutPage />);
      expect(values()).toHaveLength(VALUES.length);
      values().forEach((row, index) => {
        expect(row.querySelector("summary")).toHaveTextContent(VALUES[index]!.title);
      });
    });

    it("puts every row in one named group, so only one opens at a time", async () => {
      await renderServer(<AboutPage />);
      values().forEach((row) => expect(row).toHaveAttribute("name", "values"));
    });

    it("starts with every row closed", async () => {
      await renderServer(<AboutPage />);
      values().forEach((row) => expect(row.open).toBe(false));
    });

    it("has every answer in the HTML while closed", async () => {
      const { container } = await renderServer(<AboutPage />);
      for (const value of VALUES) expect(container).toHaveTextContent(value.body);
    });

    it("numbers the rows 01 to 05, hidden from assistive technology", async () => {
      await renderServer(<AboutPage />);
      const numbers = Array.from(values()).map((row) => {
        const number = row.querySelector('summary [aria-hidden="true"]');
        return number?.textContent;
      });
      expect(numbers).toEqual(["01", "02", "03", "04", "05"]);
    });

    it("names each row by its value alone, not its number", async () => {
      await renderServer(<AboutPage />);
      const region = screen.getByRole("region", { name: "Values" });
      const titles = within(region)
        .getAllByText((_, el) => el?.tagName === "SPAN" && !el.hasAttribute("aria-hidden"))
        .map((el) => el.textContent);
      expect(titles).toEqual(VALUES.map((value) => value.title));
    });
  });

  describe("faq and contact card", () => {
    const faqRows = () =>
      document.querySelectorAll<HTMLDetailsElement>("[data-about-faqs] details");

    it("asks each question once, in order, with its answer in the HTML", async () => {
      const { container } = await renderServer(<AboutPage />);
      expect(faqRows()).toHaveLength(ABOUT_FAQS.length);
      faqRows().forEach((row, index) => {
        const entry = ABOUT_FAQS[index]!;
        expect(row.querySelector("summary")).toHaveTextContent(entry.question);
        expect(row).toHaveAttribute("id", entry.id);
      });
      for (const entry of ABOUT_FAQS) expect(container).toHaveTextContent(entry.answer[0]!);
    });

    it("opens one question at a time, apart from the values", async () => {
      await renderServer(<AboutPage />);
      faqRows().forEach((row) => expect(row).toHaveAttribute("name", "about-faq"));
    });

    it("sets only the FAQ's title at the smaller, form-side size", async () => {
      // A long title at the section size dwarfed the form beside it; the
      // About sections keep the larger size from the mockup.
      await renderServer(<AboutPage />);
      const classes = screen
        .getAllByRole("heading", { level: 2 })
        .map((h) => [h.textContent, h.className]);
      expect(classes).toEqual([
        ["How we work", "approachTitle"],
        ["Mission", "title"],
        ["Vision", "title"],
        ["Values", "title"],
        ["Frequently asked questions", "titleSmall"],
      ]);
    });

    it("puts the FAQ last, directly below the contact card", async () => {
      // 2026-10-07, at Shivanshu's call: the way to reach us, then the questions.
      const { container } = await renderServer(<AboutPage />);
      const sections = container.querySelectorAll("section");
      expect(sections[sections.length - 1]).toHaveAttribute("data-about-faqs");
      expect(sections[sections.length - 2]).toHaveAttribute("data-testid", "contact-card");
    });

    it("carries its questions as a FAQPage, as the page shows them, for answer engines", async () => {
      // SEO System §9: FAQPage on any page with questions, as /contact and /faq (row 237).
      const { container } = await renderServer(<AboutPage />);
      const blocks = [...container.querySelectorAll('script[type="application/ld+json"]')].map(
        (el) =>
          JSON.parse(el.textContent ?? "{}") as {
            "@type"?: string;
            mainEntity?: { name: string }[];
          },
      );
      const faq = blocks.find((block) => block["@type"] === "FAQPage")!;
      expect(faq.mainEntity!.map((q) => q.name)).toEqual(ABOUT_PAGE.faqs.map((e) => e.question));
    });
  });

  describe("metadata", () => {
    it("is indexable, and canonical to /about", async () => {
      expect(metadata.robots).toMatchObject({ index: true });
      expect(metadata.alternates?.canonical).toBe("/about");
    });

    it("describes the page within the SEO length range, claiming no heritage", async () => {
      const description = String(metadata.description);
      expect(description.length).toBeGreaterThanOrEqual(DESCRIPTION_RANGE[0]);
      expect(description.length).toBeLessThanOrEqual(DESCRIPTION_RANGE[1]);
      expect(description).not.toMatch(/years|since|leading|trusted/i);
    });

    it("emits the page's own structured data, naming /about, and its questions", async () => {
      const { container } = await renderServer(<AboutPage />);
      const scripts = container.querySelectorAll('script[type="application/ld+json"]');
      expect(scripts).toHaveLength(2);
      expect(scripts[0]!.textContent).toContain("/about");
      expect(scripts[1]!.textContent).toContain('"FAQPage"');
    });

    // Unchanged by the opening's picture (the Manager, 2026-12-21).
    it("shares the mission's photograph, not the opening's", async () => {
      const card = JSON.stringify([metadata.openGraph, metadata.twitter]);
      expect(card).toContain(ABOUT_PAGE.missionImage.src);
      expect(card).not.toContain(OPENING.image!.src);
    });

    it("titles the page for search, not as a bare label", async () => {
      expect(String(metadata.title)).toMatch(/^About Smarthaus/);
    });
  });
});
