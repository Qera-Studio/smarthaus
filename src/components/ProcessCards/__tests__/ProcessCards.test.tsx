import { screen, within } from "@testing-library/react";

import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { stubBrowser } from "../../../__tests__/helpers/browser";
import { renderServer } from "../../../__tests__/helpers/server";
import { altFor } from "../../../lib/picture-alt";
import { PROCESS_CARD_COUNT } from "../../../sanity/schema/home-page";
import { ProcessCards } from "..";
import DRAWINGS from "../drawings.json";
import { PROCESS_DRAWINGS } from "../ProcessCards";

/**
 * Visit, install, maintain, on the homepage above the hardware carousel
 * (Shivanshu, 2026-12-20; on every solution page from 2026-11-16 until then).
 * jsdom draws no CSS, so the cards' places are styles.test.ts's and
 * e2e/process-cards.spec.ts's; what is here is what each card says, in what
 * order, and what a screen reader and a keyboard get of it.
 */

const PROCESS = HOME_PAGE.processCards;

const render = () => renderServer(<ProcessCards />);

/** The section its heading names. */
const cards = () => screen.getByRole("heading", { name: PROCESS.heading }).closest("section")!;

beforeEach(() => {
  stubBrowser();
});

describe("ProcessCards", () => {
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

  it(`is an ordered list of ${PROCESS_CARD_COUNT} steps, read in order`, async () => {
    await render();
    const list = within(cards()).getByRole("list");
    expect(list.tagName).toBe("OL");
    expect(within(list).getAllByRole("listitem")).toHaveLength(PROCESS_CARD_COUNT);
  });

  it("leaves the list its own role: an explicit one is redundant on an <ol>", async () => {
    await render();
    expect(cards().querySelector("ol")).not.toHaveAttribute("role");
  });

  it("titles each step with an h3, its line under it", async () => {
    await render();
    const titles = within(cards()).getAllByRole("heading", { level: 3 });
    expect(titles.map((h) => h.textContent)).toEqual(PROCESS.steps.map((step) => step.title));
    PROCESS.steps.forEach((step, index) => {
      expect(titles[index]!.nextElementSibling).toHaveTextContent(step.text);
    });
  });

  // Drawn inline, so their parts can move (Shivanshu, 2026-12-19): one
  // picture to a screen reader, named by its wrapper, its shapes hidden.
  it("draws each step's own drawing, in order, as one named picture", async () => {
    await render();
    const steps = within(cards()).getAllByRole("listitem");
    steps.forEach((card, index) => {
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
    for (const svg of cards().querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("focusable", "false");
      expect(svg.querySelector("title, desc")).toBeNull();
      expect(svg).not.toHaveAttribute("role");
    }
  });

  it("gives each drawing its size, so nothing moves as it arrives", async () => {
    await render();
    const drawings = cards().querySelectorAll("svg");
    expect(drawings).toHaveLength(PROCESS_CARD_COUNT);
    for (const svg of drawings) {
      expect(svg).toHaveAttribute("viewBox", "0 0 480 440");
      expect(svg).toHaveAttribute("width", "480");
      expect(svg).toHaveAttribute("height", "440");
    }
  });

  it("loads nothing for them: they are in the page, not fetched", async () => {
    await render();
    expect(cards().querySelectorAll("img")).toHaveLength(0);
  });

  it("sets the drawing first in each card and the words last, at its foot", async () => {
    await render();
    for (const card of within(cards()).getAllByRole("listitem")) {
      expect(card.children).toHaveLength(2);
      expect(card.firstElementChild).toHaveAttribute("role", "img");
      expect(card.lastElementChild!.querySelector("h3")).not.toBeNull();
    }
  });

  it("marks each card for its drawing's start, standing still until it is on screen", async () => {
    await render();
    for (const card of within(cards()).getAllByRole("listitem")) {
      expect(card).toHaveAttribute("data-motion", "");
    }
  });

  // A step's line shows only under a pointer, or under focus (Shivanshu,
  // 2026-12-19), so a keyboard reaches each card.
  it("puts each card in the tab order, in its place, so a keyboard shows its line", async () => {
    await render();
    for (const card of within(cards()).getAllByRole("listitem")) {
      expect(card).toHaveAttribute("tabindex", "0");
    }
  });

  // Shivanshu, 2026-12-19: the box that grew over the cards is gone, and the
  // cursor's dot no longer turns with it.
  it("turns no ground over under a pointer", async () => {
    await render();
    for (const card of within(cards()).getAllByRole("listitem")) {
      expect(card).not.toHaveAttribute("data-ground");
    }
  });

  it("keeps each title's place with its own words, read once", async () => {
    await render();
    for (const title of within(cards()).getAllByRole("heading", { level: 3 })) {
      expect(title).toHaveAttribute("data-title", title.textContent);
    }
  });

  // Split so it can fade in letter by letter: whole once for a screen
  // reader, and the letters hidden from it.
  it("says each line once, and draws it a letter at a time", async () => {
    await render();
    const steps = within(cards()).getAllByRole("listitem");
    PROCESS.steps.forEach(({ text }, index) => {
      const line = steps[index]!.querySelector("h3 + p")!;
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
      expect(lines).toHaveLength(PROCESS_CARD_COUNT);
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

  it("links nowhere and asks for nothing: the hero above already does", async () => {
    await render();
    expect(within(cards()).queryAllByRole("link")).toEqual([]);
  });

  // The homepage's own arrival: the heading by its words, then the line, then
  // the cards one after another (ScrollReveal).
  it("marks its heading, its line and its cards for the scroll reveal", async () => {
    await render();
    const heading = screen.getByRole("heading", { name: PROCESS.heading });
    expect(heading).toHaveAttribute("data-reveal-words");
    const marked = Array.from(cards().querySelectorAll("[data-reveal]"), (el) => el.tagName);
    expect(marked).toEqual(["H2", "P", "LI", "LI", "LI"]);
  });
});

describe("the process's drawings", () => {
  it(`are ${PROCESS_CARD_COUNT}, one per step`, () => {
    expect(PROCESS_DRAWINGS).toHaveLength(PROCESS_CARD_COUNT);
  });

  it("are numbered in the order they are drawn", () => {
    PROCESS_DRAWINGS.forEach((file, index) => {
      expect(file).toMatch(new RegExp(`^0${index + 1}-[a-z]+\\.svg$`));
    });
  });

  // The parts each drawing moves (Shivanshu, 2026-12-19: more of them,
  // and as the step does), each with its rule in ProcessCards.module.scss.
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
