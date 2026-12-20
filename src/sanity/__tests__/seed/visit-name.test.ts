/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { SEED } from "../../../../sanity/seed";
import { arabicFile } from "../../../../sanity/seed/ar";
import { ui } from "../../../content/ui";

/**
 * The site visit's one name in Arabic, "زيارة معاينة" (row 183). It was
 * "زيارة للموقع" until 2026-12-20, which also reads as a visit to the website:
 * "الموقع" is both the site and the website.
 */
const AMBIGUOUS = /زيار\S*(?: مجانية)? (?:لل|ال)موقع/;
const BUTTON = "Book a site visit";

/** Every field that holds exactly `text`, by its path as the Arabic files write it. */
function pathsOf(value: unknown, text: string, path = ""): string[] {
  if (value === text) return [path];
  if (Array.isArray(value))
    return value.flatMap((item, index) => pathsOf(item, text, `${path}[${index}]`));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      pathsOf(item, text, path ? `${path}.${key}` : key),
    );
  return [];
}

describe("the site visit's name in Arabic", () => {
  it("is what the pattern here is for: the old name, and not the new one or a website's", () => {
    for (const old of ["احجز زيارة للموقع", "خلال زيارة الموقع", "بعد زيارة مجانية للموقع"])
      expect(old).toMatch(AMBIGUOUS);
    for (const fine of ["احجز زيارة معاينة", "خلال زيارة المعاينة", "عند زيارة هذا الموقع"])
      expect(fine).not.toMatch(AMBIGUOUS);
  });

  it.each(SEED.map(({ id }) => id))("never reads as a visit to the website in %s", (id) => {
    const found = Object.entries(arabicFile(id)).filter(([, text]) => AMBIGUOUS.test(String(text)));
    expect(found).toEqual([]);
  });

  it("never does in the code's own words", () => {
    const source = readFileSync(join(process.cwd(), "src/content/ui.ts"), "utf8");
    expect(source.split("\n").filter((line) => AMBIGUOUS.test(line))).toEqual([]);
  });

  it("is the same on every button and heading as on the nav's button", () => {
    expect(ui("en").bookVisit).toBe(BUTTON);
    const said = SEED.flatMap(({ id, value }) =>
      pathsOf(value, BUTTON).map((path) => [id, path, arabicFile(id)[path]]),
    );
    expect(said.length).toBeGreaterThan(10);
    expect(said.filter(([, , arabic]) => arabic !== ui("ar").bookVisit)).toEqual([]);
  });
});
