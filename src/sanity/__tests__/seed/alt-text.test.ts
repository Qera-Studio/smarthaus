import { SEED } from "../../../../sanity/seed";
import { claimProblem } from "../../claims";

/**
 * Every picture in the seed says what it shows (Shivanshu, 2026-12-03: no
 * picture on the site is decoration). The seed is the ci dataset and the unit
 * tests' content, so an empty alt here is one the e2e suite would ship past
 * the Studio's own rule. A picture, in render shape, is any object with a
 * `src` under public/ or Sanity's CDN and an `alt`.
 */

type Found = { doc: string; path: string; src: string; alt: unknown };

function pictures(value: unknown, doc: string, path = ""): Found[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => pictures(v, doc, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const here: Found[] =
    typeof record.src === "string" && "alt" in record
      ? [{ doc, path, src: record.src, alt: record.alt }]
      : [];
  return [
    ...here,
    ...Object.entries(record).flatMap(([key, v]) => pictures(v, doc, `${path}.${key}`)),
  ];
}

const ALL = SEED.flatMap(({ id, value }) => pictures(value, id));
const label = ({ doc, path }: Found) => `${doc}${path}`;

describe("the seed's pictures", () => {
  it("are all found: the walk reaches every page's pictures", () => {
    // About (1), the menu (8), the solution pages (16), the hero strip, the
    // Process sheets, the hardware slides and the blog: forty-seven in all,
    // since the partner cards' two logos and About's towers went in 2.1.0.
    expect(ALL.length).toBeGreaterThanOrEqual(47);
    for (const doc of ["aboutPage", "siteSettings", "homePage", "solution-cameras"]) {
      expect(ALL.some((p) => p.doc === doc)).toBe(true);
    }
  });

  // Each says what it shows in a phrase.
  it.each(ALL.map((p) => [label(p), p] as const))("%s has words", (_, { alt }) => {
    expect(typeof alt).toBe("string");
    expect(alt).toMatch(/\p{L}{2}/u);
    expect((alt as string).trim()).toBe(alt);
  });

  it.each(ALL.map((p) => [label(p), p] as const))("%s keeps to the house rules", (_, { alt }) => {
    expect(claimProblem(alt as string)).toBeNull();
  });

  it("describes the pictures written on 2026-12-03, each in its own words", () => {
    const written = ALL.filter(
      (p) =>
        p.src.startsWith("/about/") ||
        p.src.startsWith("/hero/navBar/") ||
        /^\/solutions\/[^/]+\/features\./.test(p.src),
    );
    // Seventeen since About's towers went (2026-12-12), and its opening's
    // picture (2026-12-21).
    expect(written).toHaveLength(18);
    expect(new Set(written.map((p) => p.alt)).size).toBe(18);
  });

  it("never names the picture as one: a screen reader already says 'image'", () => {
    for (const { alt } of ALL) expect(alt).not.toMatch(/^(image|picture|photo) of\b/i);
  });

  it("never names a maker in a menu or feature picture: none is confirmed for them", () => {
    const written = ALL.filter(
      (p) => p.src.startsWith("/hero/navBar/") || p.src.startsWith("/solutions/"),
    );
    expect(written).toHaveLength(24);
    for (const { alt } of written) expect(alt).not.toMatch(/eufy|sifly|google|nest|amazon|echo/i);
  });
});
