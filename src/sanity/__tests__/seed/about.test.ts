import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ABOUT_PAGE } from "../../../../sanity/seed/about-page";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";

const {
  faqs: ABOUT_FAQS,
  approach: APPROACH,
  mission: MISSION,
  opening: OPENING,
  values: VALUES,
  vision: VISION,
} = ABOUT_PAGE;
// The two partnerships confirmed (docs/project-guide.md, Claims, 2026-10-06).
const PARTNERS = ["TIS", "Fibaro"];

/**
 * The About copy makes promises a buyer will hold the company to, confirmed
 * by Shivanshu on 2026-10-07 (docs/project-guide.md, claims audit). These pin it, so a
 * change to a promise is a deliberate edit to this suite too, and keep out
 * what the house rules forbid: em dashes, superlatives, invented heritage.
 */

const all = [
  OPENING.lead,
  OPENING.body,
  MISSION.lead,
  MISSION.body,
  VISION.lead,
  VISION.body,
].concat(
  VALUES.flatMap((value) => [value.title, value.body]),
  APPROACH.flatMap((step) => [step.title, step.body]),
  ABOUT_FAQS.flatMap((entry) => [entry.question, ...entry.answer]),
);

describe("About content", () => {
  it("states the mission as one team for the whole home", () => {
    expect(MISSION.lead).toBe(
      "To make one company responsible for everything that runs your home.",
    );
    expect(MISSION.body).toMatch(/design, install and maintain the whole system ourselves/);
  });

  // Shivanshu's words, 2026-12-19.
  it("opens on one team, and what it does, word for word", () => {
    expect(OPENING).toMatchObject({
      lead: "One team for everything that runs your home",
      body: "We design, install and maintain home automation and security for Dubai villas.",
    });
  });

  it("stands Shivanshu's own picture under its opening, not a stock one", () => {
    expect(OPENING.image).toEqual({
      src: "/about/meeting-over-dubai.jpg",
      width: 2560,
      height: 1440,
      alt: "Three people in suits at a meeting room window high over Downtown Dubai at sunset, reading a page together",
    });
    expect(existsSync(join(process.cwd(), "public", OPENING.image!.src))).toBe(true);
  });

  it("claims nothing in its opening that the search description does not", () => {
    expect(ABOUT_PAGE.seo.description).toMatch(
      /one team that designs, installs and maintains home automation and security for Dubai villas/,
    );
  });

  // Named plainly again since 2026-12-19 (Shivanshu); "What we're for" until then.
  it("heads the two statements Mission and Vision", () => {
    expect([ABOUT_PAGE.missionHeading, ABOUT_PAGE.visionHeading]).toEqual(["Mission", "Vision"]);
  });

  it("says the opening, the headings and the vision in Arabic too", () => {
    const arabic = JSON.parse(
      readFileSync(join(process.cwd(), "sanity/seed/ar/aboutPage.json"), "utf8"),
    ) as Record<string, string>;
    for (const key of [
      "opening.lead",
      "opening.body",
      "opening.image.alt",
      "missionHeading",
      "visionHeading",
      "vision.lead",
      "vision.body",
    ]) {
      expect([key, arabic[key]]).toEqual([key, expect.stringMatching(/[\u0600-\u06ff]{3}/)]);
    }
    expect(arabic["opening.lead"]).not.toBe(arabic["mission.lead"]);
  });

  it("states the vision as a home that asks nothing", () => {
    expect(VISION.lead).toBe("A home that asks nothing of you");
  });

  it("has the five values, in the mockup's order", () => {
    expect(VALUES.map((value) => value.title)).toEqual([
      "We finish what we start",
      "We say what we can't do",
      "The work is in the walls",
      "Your home stays private",
      "We'd rather visit than guess",
    ]);
  });

  it("keeps the privacy and visit promises word for word", () => {
    const body = (title: string) => VALUES.find((value) => value.title === title)!.body;
    expect(body("Your home stays private")).toContain(
      "We don't photograph finished homes, publish addresses or share plans. Footage stays on equipment in your house.",
    );
    expect(body("We'd rather visit than guess")).toBe(
      "No quote leaves without someone standing in the house first.",
    );
  });

  it("has the six approach steps, in the mockup's order", () => {
    expect(APPROACH.map((step) => step.title)).toEqual([
      "We start at the boundary",
      "We visit before we quote",
      "We work with what's there",
      "We design for people, not specs",
      "We document everything",
      "We stay afterwards",
    ]);
  });

  // Shivanshu, 2026-12-21: every card's text about as long as the next, so six
  // cards of one height read as a set.
  it.each(APPROACH.map((step) => [step.title, step.body]))(
    'holds the text of "%s" to 20 to 25 words',
    (_, body) => {
      const words = body.split(/\s+/).length;
      expect(words).toBeGreaterThanOrEqual(20);
      expect(words).toBeLessThanOrEqual(25);
    },
  );

  it("keeps the visit's confirmed facts word for word", () => {
    // Confirmed by Shivanshu, 2026-10-07: who visits, for how long, and what
    // kind of price follows.
    const visit = APPROACH.find((step) => step.title === "We visit before we quote")!.body;
    expect(visit).toContain("A technician and a technical lead spend about 90 minutes");
    expect(visit).toContain("fixed and itemised, not an estimate");
  });

  it("gives card 4 its own text, not card 1's again", () => {
    // The mockup repeated card 1's body under card 4; Shivanshu sent the real
    // one the same day.
    const bodies = APPROACH.map((step) => step.body);
    expect(new Set(bodies).size).toBe(bodies.length);
    expect(APPROACH[3]!.body).toMatch(/^A system that needs an expert to operate has failed\./);
  });

  it("gives every step an icon that exists, used once", () => {
    const icons = APPROACH.map((step) => step.icon);
    expect(new Set(icons).size).toBe(icons.length);
    for (const icon of icons) {
      expect(existsSync(join(process.cwd(), "public", "about", "icons", icon))).toBe(true);
    }
  });

  describe("FAQ", () => {
    const answer = (id: string) => ABOUT_FAQS.find((entry) => entry.id === id)!.answer.join(" ");

    it("asks five questions with unique, stable ids", () => {
      const ids = ABOUT_FAQS.map((entry) => entry.id);
      expect(ids).toHaveLength(5);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    });

    // The numbers themselves came off the site on 2026-12-20 (Shivanshu).
    it("names the company and who licenses it, with no licence number", () => {
      const who = answer("who-is-behind-smarthaus");
      expect(who).toContain(SITE_SETTINGS.identity.legalName);
      expect(who).toContain("licensed by SIRA, the Security Industry Regulatory Agency.");
      expect(who).not.toMatch(/\d/);
    });

    it("names the partners that are confirmed", () => {
      const named = answer("what-do-you-install");
      for (const partner of PARTNERS) expect(named).toContain(partner);
    });

    it("repeats the handover and privacy promises, adding nothing", () => {
      expect(answer("what-do-i-keep")).toContain("never locked to us");
      expect(answer("is-my-home-private")).toContain(
        "camera footage stays on equipment in your house",
      );
    });

    it("leaves no answer pending, so none needs a placeholder", () => {
      for (const entry of ABOUT_FAQS) expect(entry.pending).toBeUndefined();
    });
  });

  it("gives every value a title and a body", () => {
    for (const value of VALUES) {
      // A heading, so no full stop (2026-12-12).
      expect(value.title).not.toMatch(/\.$/);
      expect(value.body.length).toBeGreaterThan(20);
    }
  });

  it("keeps value titles unique, since each is the list key", () => {
    const titles = VALUES.map((value) => value.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("uses no em dash", () => {
    for (const text of all) expect(text).not.toMatch(/\u2014/);
  });

  it.each([
    /!/,
    /\bbest-in-class\b/i,
    /\bleading\b/i,
    /\bcutting-edge\b/i,
    /\byears of\b/i,
    /\bsince \d{4}\b/i,
  ])("claims nothing the brand cannot evidence (%s)", (pattern) => {
    for (const text of all) expect(text).not.toMatch(pattern);
  });
});
