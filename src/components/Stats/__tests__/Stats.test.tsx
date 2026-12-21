import { screen, within } from "@testing-library/react";
import { lang } from "next/root-params";

import { getDoc } from "../../../sanity/fetch";

import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { Stats } from "../Stats";
import { renderServer } from "../../../__tests__/helpers/server";

const STATS = HOME_PAGE.stats.items;

/**
 * "The work so far" makes four claims about Smarthaus's own record, so it sits
 * under the claims audit (docs/project-guide.md). What fails silently: a figure dropped or
 * reordered, a label that no longer reads with its number, and a superlative
 * or "trusted by" slipping in beside the figures.
 */

const items = () => within(screen.getByRole("list")).getAllByRole("listitem");

// jsdom has no IntersectionObserver or matchMedia, which RollingFigures reads;
// its behaviour is tested in RollingFigures.test.tsx.
beforeAll(async () => {
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    value: class {
      observe() {}
      disconnect() {}
    },
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false }),
  });
});

describe("Stats", () => {
  it("is a region named by its h2", async () => {
    await renderServer(<Stats />);
    const region = screen.getByRole("region", { name: "The work so far" });
    expect(region.tagName).toBe("SECTION");
    expect(region).toHaveAttribute("data-stats");
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent("The work so far");
  });

  // Shivanshu, 2026-12-21: no visible title. Hidden the way a screen reader
  // still reads it, so the section keeps its name and the page its outline.
  it("reads its title and does not show it, and never waits for it to arrive", async () => {
    await renderServer(<Stats />);
    const title = screen.getByRole("heading", { level: 2 });
    expect(title).toHaveClass("visually-hidden", { exact: true });
    expect(title).not.toHaveAttribute("hidden");
    expect(title).not.toHaveAttribute("aria-hidden");
    // A reveal would hold a hidden title at no opacity, and count its words.
    expect(title).not.toHaveAttribute("data-reveal");
    expect(title.children).toHaveLength(0);
  });

  it("opens on the line, then the figures, with nothing between them", async () => {
    await renderServer(<Stats />);
    const region = screen.getByRole("region");
    expect(Array.from(region.children).map((el) => el.tagName)).toEqual(["H2", "P", "UL"]);
  });

  it("lists every figure once, in order", async () => {
    await renderServer(<Stats />);
    expect(items()).toHaveLength(STATS.length);
    items().forEach((item, index) => {
      const stat = STATS[index]!;
      expect(item).toHaveTextContent(`${stat.value} ${stat.label}`);
    });
  });

  it("reads each figure number first, as a sentence", async () => {
    // The space between the two spans is what keeps a screen reader from
    // running "150+Residential" together.
    await renderServer(<Stats />);
    expect(items()[0]!.textContent).toBe("150+ Households we've worked for");
  });

  it("adds no heading inside the cards", async () => {
    await renderServer(<Stats />);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });
});

describe("the line above the figures", () => {
  const LINE = HOME_PAGE.stats.statement;
  const line = () => document.querySelector<HTMLElement>("[data-stats-statement]")!;
  const units = () => Array.from(line().querySelectorAll<HTMLElement>("span"));

  it("reads as the seed's one sentence, after the title", async () => {
    await renderServer(<Stats />);
    expect(line().tagName).toBe("P");
    expect(line().textContent!.replaceAll("\u00a0", " ")).toBe(LINE);
    expect(line().previousElementSibling).toHaveAttribute("id", "stats");
  });

  it("gives every character a span of its own, in reading order, and no other element", async () => {
    await renderServer(<Stats />);
    const chars = units();
    expect(chars.map((el) => el.textContent)).toEqual(Array.from(LINE.replaceAll(" ", "")));
    // sibling-index() counts every element on the line: any other would skew it.
    expect(line().children).toHaveLength(chars.length);
  });

  it("writes no style attribute, which the strict CSP would report", async () => {
    await renderServer(<Stats />);
    expect(line().querySelectorAll("[style]")).toHaveLength(0);
    expect(line()).not.toHaveAttribute("style");
  });

  it("leaves the spaces as plain text, so it wraps where words do", async () => {
    await renderServer(<Stats />);
    expect(units().filter((el) => /\s/.test(el.textContent!))).toEqual([]);
  });

  // Linux and Windows set the face a little wider, and "up to." dropped to a row
  // of its own there (2026-12-21).
  // Four in English; four in Arabic ran off a 360px phone, and three off 320.
  it.each([
    ["en", 4],
    ["ar", 2],
  ] as const)("ties its last words, and no others: in %s, %i", async (locale, tied) => {
    jest.mocked(lang).mockResolvedValue(locale);
    try {
      await renderServer(<Stats />);
      const runs = line().textContent!.split(" ");
      expect(runs.at(-1)!.split("\u00a0")).toHaveLength(tied);
      expect(runs.slice(0, -1).join("")).not.toContain("\u00a0");
    } finally {
      jest.mocked(lang).mockResolvedValue("en");
    }
  });

  it("is left out, the name and figures standing, where the dataset has no line yet", async () => {
    const seed = jest.requireActual("../../../../sanity/seed") as {
      seedDoc: (id: string) => object;
    };
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "homePage"
          ? { ...HOME_PAGE, stats: { ...HOME_PAGE.stats, statement: undefined } }
          : seed.seedDoc(id),
      );
    try {
      await renderServer(<Stats />);
      expect(document.querySelector("[data-stats-statement]")).toBeNull();
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(HOME_PAGE.stats.heading);
      expect(items()).toHaveLength(4);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("goes a word at a time in Arabic, so no span parts two joined letters", async () => {
    jest.mocked(lang).mockResolvedValue("ar");
    try {
      await renderServer(<Stats />);
      const words = line().textContent!.split(/[ \u00a0]/);
      expect(units().map((el) => el.textContent)).toEqual(words);
      expect(line().children).toHaveLength(words.length);
    } finally {
      jest.mocked(lang).mockResolvedValue("en");
    }
  });
});

describe("STATS content", () => {
  it("carries the four figures Shivanshu confirmed on 2026-10-07", async () => {
    expect(STATS).toEqual([
      { value: "150+", label: "Households we've worked for" },
      { value: "200+", label: "Homes we've fitted" },
      { value: "350+", label: "Systems installed" },
      { value: "90%", label: "Care plans renewed for another year" },
    ]);
  });

  it("keeps every value a bare figure", async () => {
    for (const { value } of STATS) expect(value).toMatch(/^\d+(\+|%)$/);
  });

  it("keeps labels unique, since each is the list key", async () => {
    const labels = STATS.map((stat) => stat.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it.each([/trusted/i, /leading/i, /best/i, /years/i, /\bover\b/i, /—/])(
    "claims nothing beyond the figures (%s)",
    (pattern) => {
      for (const { label } of STATS) expect(label).not.toMatch(pattern);
    },
  );
});
