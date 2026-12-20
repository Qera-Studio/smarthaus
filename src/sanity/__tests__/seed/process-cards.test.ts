/**
 * @jest-environment node
 */
import AR from "../../../../sanity/seed/ar/homePage.json";
import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { SOLUTION_PAGES } from "../../../../sanity/seed/solutions";
import { PROCESS_DRAWINGS } from "../../../components/ProcessCards/ProcessCards";
import { claimProblem } from "../../claims";
import { homePage, PROCESS_CARD_COUNT } from "../../schema/home-page";
import type { SchemaField } from "../../schema/primitives";

/**
 * The homepage's three process cards (Shivanshu, 2026-12-20: "i want that on
 * the landing, it has no use on the solution pages"): what the Studio holds an
 * editor to, and the words they were first written with, drafted from the
 * About page's confirmed promises and the same on all eight solution pages
 * from 2026-11-16 until they moved.
 */

const field = (from: { fields?: SchemaField[] }, name: string): SchemaField => {
  const found = from.fields?.find((f) => f.name === name);
  if (!found) throw new Error(`no field "${name}"`);
  return found;
};

/** Which rule methods a field's validation calls, with their arguments. */
function rules(target: SchemaField): [string, unknown[]][] {
  const called: [string, unknown[]][] = [];
  const rule: unknown = new Proxy(
    {},
    {
      get:
        (_t, prop: string) =>
        (...args: unknown[]) => {
          called.push([prop, args]);
          return rule;
        },
    },
  );
  target.validation?.(rule as never);
  return called;
}

describe("the process cards' fields", () => {
  const process = field(homePage, "processCards");
  const steps = field(process, "steps");
  const step = steps.of![0] as SchemaField;

  it("sits between the standards and the sheets, in a tab of its own", () => {
    const names = homePage.fields!.map((f) => f.name);
    expect(names.indexOf("processCards")).toBe(names.indexOf("connectivity") + 1);
    expect(process.group).toBe("processCards");
    expect(homePage.groups).toContainEqual({ name: "processCards", title: "Process cards" });
  });

  it("is required: the homepage draws it always, and a build without it fails", () => {
    expect(rules(process).map(([m]) => m)).toContain("required");
  });

  it("holds its heading, the line under it and its steps, in that order", () => {
    expect(process.fields!.map((f) => f.name)).toEqual(["heading", "subtext", "steps"]);
  });

  it("asks for its heading as one line and its line as a paragraph, through the claims audit", () => {
    expect(field(process, "heading").type).toBe("localeString");
    expect(field(process, "subtext").type).toBe("localeText");
  });

  it(`has exactly ${PROCESS_CARD_COUNT} steps: one per drawing`, () => {
    expect(PROCESS_CARD_COUNT).toBe(3);
    expect(rules(steps)).toEqual([
      ["required", []],
      ["length", [PROCESS_CARD_COUNT]],
    ]);
  });

  it("tells an editor which step is which, since the drawings follow the order", () => {
    expect(steps.title).toMatch(/visit, install, maintain/);
  });

  it("gives each step a title and a line or two, both required", () => {
    expect(step.fields!.map((f) => [f.name, f.type])).toEqual([
      ["title", "localeString"],
      ["text", "localeText"],
    ]);
    for (const f of step.fields!) expect(rules(f).map(([m]) => m)).toContain("required");
  });

  it("shows each step by its title in the Studio's list", () => {
    expect(step.preview).toEqual({ select: { title: "title.en" } });
  });

  it("takes no picture: the drawings are code's", () => {
    const types = [...process.fields!, ...step.fields!].map((f) => f.type);
    expect(types).not.toContain("figure");
    expect(types).not.toContain("image");
  });
});

describe("the process cards, as they were first written", () => {
  const { processCards: process } = HOME_PAGE;
  const lines = [
    process.heading,
    process.subtext,
    ...process.steps.flatMap((s) => [s.title, s.text]),
  ];

  it(`are exactly ${PROCESS_CARD_COUNT}, one per drawing`, () => {
    expect(process.steps).toHaveLength(PROCESS_CARD_COUNT);
    expect(PROCESS_DRAWINGS).toHaveLength(PROCESS_CARD_COUNT);
  });

  it("pass the claims audit, with no em dash and no exclamation mark", () => {
    for (const line of lines) {
      expect([line, claimProblem(line)]).toEqual([line, null]);
      expect(line).not.toMatch(/[\u2014!]/);
    }
  });

  // The licence numbers and the price are said elsewhere, or nowhere.
  it("name no price, no maker and no licence", () => {
    for (const line of lines) expect(line).not.toMatch(/AED|SIRA|licen[cs]e|\d{3,}/i);
  });

  it("goes visit, install, maintain, the order its drawings are in", () => {
    expect(process.steps.map((step) => step.title)).toEqual([
      "Site visit",
      "Installation",
      "Maintenance",
    ]);
  });

  it("names each step once, short enough for one line on a card", () => {
    const titles = process.steps.map((step) => step.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const title of titles) expect(title.length).toBeLessThanOrEqual(16);
  });

  it("keeps each step to two or three lines on a card at 1440", () => {
    for (const { text } of process.steps) expect(text.length).toBeLessThanOrEqual(120);
  });

  it("keeps the line under its heading to two lines, centred", () => {
    expect(process.subtext.length).toBeLessThanOrEqual(120);
  });

  it("describes the visit only as confirmed: a technician and a technical lead, about 90 minutes, a fixed and itemised price", () => {
    const visit = process.steps[0]!.text;
    expect(visit).toContain("technician and a technical lead");
    expect(visit).toContain("about 90 minutes");
    expect(visit).toContain("fixed and itemised");
  });

  it("promises at handover only the record the About page confirms", () => {
    expect(process.steps[1]!.text).toMatch(/record of what went in, where it sits/);
  });

  it("promises after it only maintenance, updates and one number to call", () => {
    expect(process.steps[2]!.text).toMatch(/^Maintenance, updates and one number to call/);
  });

  it("says nothing about response times, warranties or guarantees, none of them confirmed", () => {
    for (const line of lines) {
      expect(line).not.toMatch(/\b(?:hours?|days?|guarantee|warrant(?:y|ies)|24\/7)\b/i);
    }
  });
});

describe("the move off the solution pages", () => {
  it("left no process on any of them, in the seed or the Studio", () => {
    for (const [id, page] of Object.entries(SOLUTION_PAGES)) {
      expect([id, "process" in page]).toEqual([id, false]);
    }
  });

  it("brought the Arabic with it, line for line", () => {
    const arabic = AR as Record<string, string>;
    const keys = [
      "heading",
      "subtext",
      ...HOME_PAGE.processCards.steps.flatMap((_, at) => [
        `steps[${at}].title`,
        `steps[${at}].text`,
      ]),
    ];
    for (const key of keys) {
      const line = arabic[`processCards.${key}`];
      expect([key, line]).toEqual([key, expect.stringMatching(/[\u0600-\u06ff]/)]);
      expect(claimProblem(line!)).toBeNull();
    }
  });
});
