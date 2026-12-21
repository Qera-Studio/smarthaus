/**
 * @jest-environment node
 */
import AR from "../../../../sanity/seed/ar/homePage.json";
import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { claimProblem } from "../../claims";
import { homePage } from "../../schema/home-page";
import type { SchemaField } from "../../schema/primitives";

/**
 * The homepage's six cards (Shivanshu, 2026-12-21): what the Studio holds an
 * editor to, and his words, which are promises: a second visit with a working
 * system, eight hours, and what is never photographed, published or shared.
 * Changing one is his decision, so each is written out here.
 */

const field = (from: { fields?: SchemaField[] }, name: string): SchemaField => {
  const found = from.fields?.find((f) => f.name === name);
  if (!found) throw new Error(`no field "${name}"`);
  return found;
};

/** Which rule methods a field's validation calls. */
function rules(target: SchemaField): string[] {
  const called: string[] = [];
  const rule: unknown = new Proxy(
    {},
    {
      get: (_t, prop: string) => () => {
        called.push(prop);
        return rule;
      },
    },
  );
  target.validation?.(rule as never);
  return called;
}

const CARDS = ["privacy", "team", "response", "licence", "lockIn", "demo"] as const;
const bento = field(homePage, "bento");
const copy = HOME_PAGE.bento;
const ar = Object.entries(AR as Record<string, string>).filter(([path]) =>
  path.startsWith("bento."),
);

describe("the six cards' fields", () => {
  it("sit after the process cards, in a tab of their own", () => {
    const names = homePage.fields!.map((f) => f.name);
    expect(names.indexOf("bento")).toBe(names.indexOf("processCards") + 1);
    expect(bento.group).toBe("bento");
    expect(homePage.groups).toContainEqual({ name: "bento", title: "Six cards" });
  });

  it("are the heading and the six cards, in the drawn order, every one required", () => {
    expect(bento.fields!.map((f) => f.name)).toEqual(["heading", "lead", ...CARDS]);
    expect(rules(bento)).toContain("required");
    for (const f of bento.fields!) expect([f.name, rules(f)]).toEqual([f.name, rules(bento)]);
  });

  it("hold every line in both languages, and only the digits in one", () => {
    const types = CARDS.flatMap((card) =>
      field(bento, card).fields!.map((f) => [`${card}.${f.name}`, f.type] as const),
    );
    const plain = types.filter(([, type]) => !String(type).startsWith("locale"));
    expect(plain).toEqual([
      ["team.figure", "string"],
      ["response.figure", "string"],
    ]);
    for (const card of CARDS)
      for (const f of field(bento, card).fields!)
        expect([f.name, rules(f).includes("required")]).toEqual([f.name, true]);
  });

  it("tell an editor which titles are read in place of a figure", () => {
    expect(field(field(bento, "team"), "title").title).toMatch(/screen reader/);
    expect(field(field(bento, "response"), "title").title).toMatch(/screen reader/);
  });

  it("take no picture: the drawings and the emblem are code's", () => {
    const types = CARDS.flatMap((card) => field(bento, card).fields!.map((f) => f.type));
    expect(types).not.toContain("figure");
    expect(types).not.toContain("image");
  });
});

describe("the six cards' words", () => {
  const lines = CARDS.flatMap((card) => Object.values(copy[card]));

  it("are his, line by line", () => {
    expect([copy.heading, copy.lead]).toEqual([
      "What you can hold us to",
      "Six things that stay true from the first call to long after the installation.",
    ]);
    expect([AR["bento.heading"], AR["bento.lead"]]).toEqual([
      "ما نلتزم به معك",
      "ستة أمور تبقى ثابتة من أول مكالمة وحتى ما بعد التركيب بوقت طويل.",
    ]);
    expect(copy.privacy).toEqual({
      title: "Privacy matters",
      text: "Footage stays on equipment in your house. We never photograph finished homes, publish addresses or share plans.",
    });
    expect(copy.team).toEqual({
      figure: "1",
      word: "team",
      title: "One team",
      text: "Security and automation, from the same people",
    });
    expect(copy.response).toEqual({
      figure: "08",
      title: "8 hours",
      text: "A technical team at your door in 8 hours with a fix or a clear plan. No ticket queue.",
    });
    expect(copy.licence).toEqual({
      title: "SIRA Licensed in Dubai",
      text: "Cameras and access control in Dubai need a SIRA licence. We hold one, and our technicians carry SIRA cards.",
    });
    expect(copy.lockIn).toEqual({ title: "No Lock-in" });
    expect(copy.demo).toEqual({
      cta: "Get a demo",
      title: "Try it before you pay",
      text: "Once we know what you want, we bring a working system to a second visit. Open a lock, dim a light and check a camera from your own phone before you spend a dirham.",
    });
  });

  it("pass the claims audit in both languages, with no em dash and no exclamation mark", () => {
    for (const line of [copy.heading, copy.lead, ...lines, ...ar.map(([, value]) => value)]) {
      expect([line, claimProblem(line)]).toEqual([line, null]);
      expect(line).not.toMatch(/[\u2014!]/);
    }
  });

  // The licence is Dubai's, and its number is on the legal pages alone.
  it("say the licence is Dubai's, and give no number, price or maker", () => {
    expect(copy.licence.title).toMatch(/Dubai/);
    expect(copy.licence.text).toMatch(/in Dubai/);
    expect(copy.licence.text).not.toMatch(/UAE|Emirates|Abu Dhabi|Sharjah/);
    for (const line of [...lines, ...ar.map(([, value]) => value)])
      expect(line).not.toMatch(/AED|SSP|\d{3,}|Fibaro|TIS|Aqara|LifeSmart/);
  });

  it("promise as many things as there are cards", () => {
    expect(copy.lead).toMatch(/^Six /);
    expect(CARDS).toHaveLength(6);
  });

  it("never call the visit free, in either language", () => {
    for (const line of [...lines, ...ar.map(([, value]) => value)])
      expect(line).not.toMatch(/\bfree\b|مجان/i);
  });

  it("have Arabic for every line but the digits, in Arabic script", () => {
    const english = [
      "bento.heading",
      "bento.lead",
      ...CARDS.flatMap((card) =>
        Object.keys(copy[card])
          .filter((name) => name !== "figure")
          .map((name) => `bento.${card}.${name}`),
      ),
    ];
    expect(ar.map(([path]) => path).sort()).toEqual(english.sort());
    for (const [path, value] of ar)
      expect([path, /[\u0600-\u06ff]/.test(value)]).toEqual([path, true]);
  });

  it("keep the figure and the title that is read in its place to one number, in both languages", () => {
    expect(Number(copy.response.figure)).toBe(8);
    const spoken = [copy.response.title, copy.response.text];
    const spokenAr = ["title", "text"].map(
      (name) => AR[`bento.response.${name}` as keyof typeof AR],
    );
    for (const line of [...spoken, ...spokenAr]) expect(line).toMatch(/(^|\D)8(\D|$)/);
  });
});
