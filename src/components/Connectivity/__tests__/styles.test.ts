import { compile } from "sass";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PROTOCOLS } from "../protocols";

/**
 * The section's stylesheet contract, on the compiled CSS (Figma 4914:839).
 * jsdom applies no CSS Modules, so the layout is held here: a 1220 by 594
 * block centred in the column from md and edge to edge on a phone, 64px from
 * what is above and below it, on Figma's ground, and the marks in two rows of
 * three, then one spread row. e2e/connectivity.spec.ts measures it drawn.
 */

const SOURCE = join(__dirname, "../Connectivity.module.scss");
const compiled = compile(SOURCE).css;
// The component's own rules: the layer order Sass emits from _variables comes first.
const flat = compiled.slice(compiled.indexOf("@layer components {")).replace(/\s+/g, " ");

/** The declarations of every rule whose selector is exactly this, joined. */
function rule(selector: string, within = flat) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = [...within.matchAll(new RegExp(`(?:^|[{}\\s])${escaped}\\s*\\{([^{}]*)\\}`, "g"))];
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return found.map((match) => match[1]).join(" ");
}

/** Every @media block with this query, joined. */
function media(query: string) {
  const blocks: string[] = [];
  for (let start = flat.indexOf(`@media ${query}`); start !== -1;) {
    let depth = 0;
    let end = flat.indexOf("{", start);
    for (; end < flat.length; end += 1) {
      if (flat[end] === "{") depth += 1;
      if (flat[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    blocks.push(flat.slice(start, end + 1));
    start = flat.indexOf(`@media ${query}`, end);
  }
  if (!blocks.length) throw new Error(`no @media ${query}`);
  return blocks.join(" ");
}

const PHONE = "(max-width: 767px)";
const MD = "(min-width: 768px)";
const LG = "(min-width: 1024px)";

describe("Connectivity.module.scss", () => {
  it("sits in the components layer, and nowhere else", () => {
    expect(compiled).toContain("@layer components {");
    expect(compiled.match(/@layer [a-z]+ \{/g)).toEqual(["@layer components {"]);
  });

  describe("the block", () => {
    // One value for the two, so they cannot drift apart (Shivanshu, 2026-12-21).
    it("is capped at 1220px, as the contact card is", () => {
      expect(rule(".section")).toMatch(/max-inline-size: 76.25rem/);
      const { css: card } = compile(join(__dirname, "../../ContactCard/ContactCard.module.scss"));
      expect(card).toMatch(/\.card \{[^}]*max-inline-size: 76.25rem/);
    });

    it("runs edge to edge on a phone, out past the column's gutters", () => {
      expect(rule(".section")).toMatch(/margin-inline: calc\(-1 \* var\(--page-gutter\)\)/);
      expect(rule(".section")).toMatch(/padding-inline: var\(--page-gutter\)/);
    });

    it("is centred in the column from md", () => {
      expect(rule(".section", media(MD))).toMatch(/margin-inline: auto/);
    });

    // Back to the frame's height on 2026-12-14 (Shivanshu: too short).
    it("is the frame's 594px tall at least, its content 88px in, from lg", () => {
      expect(rule(".section", media(LG))).toMatch(/min-block-size: 37\.125rem/);
      expect(rule(".section", media(LG))).toMatch(/padding: 88px/);
    });

    it("puts the copy at the head and the marks at the foot, 64px apart at least", () => {
      const block = rule(".section");
      expect(block).toMatch(/flex-direction: column/);
      expect(block).toMatch(/justify-content: space-between/);
      expect(rule(".section", media(MD))).toMatch(/gap: 64px/);
    });

    it("gives the marks 96px of room on a phone (Shivanshu, 2026-12-21)", () => {
      expect(rule(".section")).toMatch(/gap: 96px/);
    });

    it("stands 64px from what is above and below it (Shivanshu, 2026-11-16)", () => {
      expect(rule(".section")).toMatch(/margin-block: 64px/);
    });

    it("is painted with Figma's ground, baked to a picture that exists", () => {
      // As an SVG, its six 100px blurs cost WebKit whole frames on a phone.
      expect(rule(".section")).toMatch(
        /background-image: url\("\/landing\/connectivity\/ground\.webp"\)/,
      );
      const file = readFileSync(join(process.cwd(), "public/landing/connectivity/ground.webp"));
      expect(file.subarray(8, 12).toString()).toBe("WEBP");
    });

    it("covers the block with the ground's top kept and its middle centred", () => {
      // Kept at the left, a phone's tall box put the bright corner under the
      // line (4.4:1); centred, it reads 8:1 (measured 2026-11-16).
      expect(rule(".section")).toMatch(/background-size: cover/);
      expect(rule(".section")).toMatch(/background-position: center top/);
    });

    it("keeps a dark ground under the picture, and in its place if it never loads", () => {
      expect(rule(".section")).toMatch(/background-color: var\(--brown-900\)/);
    });

    it("keeps its own colours under forced colours, over a picture they cannot change", () => {
      expect(media("(forced-colors: active)")).toMatch(
        /\.section \{ forced-color-adjust: none; \}/,
      );
    });
  });

  describe("the copy", () => {
    it("sets the heading as every section's", () => {
      expect(rule(".heading")).toMatch(/font-size: var\(--heading-section\)/);
      expect(rule(".heading")).toMatch(/color: var\(--color-text-inverse\)/);
    });

    // Shivanshu, 2026-12-21: 4px smaller, on a closer line and fainter, so it
    // no longer reads as large as the heading.
    it("sets the line at 16px on 1.2, no wider than 900px", () => {
      const lead = rule(".lead");
      expect(lead).toMatch(/font-size: var\(--font-size-base\)/);
      expect(lead).toMatch(/line-height: 1\.2/);
      expect(lead).toMatch(/max-inline-size: 56\.25rem/);
    });

    // The least of each that holds 4.5:1; e2e/connectivity.spec.ts measures it.
    it("fades the line to 77% on a phone and 90% from there up", () => {
      expect(rule(".lead")).toMatch(/color: rgba\(248, 245, 240, 0\.77\)/);
      expect(media("(min-width: 480px)")).toMatch(
        /\.lead \{ color: rgba\(248, 245, 240, 0\.9\); \}/,
      );
    });

    it("sets the line 12px under the heading, with nothing under it to clear", () => {
      expect(rule(".copy")).toMatch(/gap: 12px/);
      expect(rule(".lead")).not.toMatch(/margin-block-end/);
    });
  });

  describe("the marks", () => {
    it("are three to a row in equal columns until lg, on a phone too", () => {
      expect(rule(".marks").match(/grid-template-columns: [^;]+/g)).toEqual([
        "grid-template-columns: repeat(3, minmax(0, 1fr))",
      ]);
      expect(rule(".marks")).toMatch(/align-items: center/);
      expect(flat).not.toMatch(/repeat\(2,/);
    });

    it("are one row spread edge to edge from lg", () => {
      const marks = rule(".marks", media(LG));
      expect(marks).toMatch(/display: flex/);
      expect(marks).toMatch(/justify-content: space-between/);
    });

    it("shrink only where a column is narrower than the file", () => {
      expect(rule(".mark")).toMatch(/max-inline-size: 100%/);
      expect(rule(".mark")).toMatch(/block-size: auto/);
    });

    describe("on a phone", () => {
      const fitted = rule(".mark", media(PHONE));

      it("are fitted whole into one box each, no taller than the files", () => {
        expect(fitted).toMatch(/inline-size: 100%/);
        expect(fitted).toMatch(/object-fit: contain/);
        expect(fitted).toMatch(/max-block-size: 32px/);
        expect(PROTOCOLS.every(({ height }) => height === 32)).toBe(true);
      });

      // The box's shape is what matches them: a word wider than it is held by
      // its width, a badge narrower than it by its height. A box as wide as
      // the widest word would hold every mark by its height, as before.
      it("in a box between the badges' shape and the words'", () => {
        const [, across, down] = fitted.match(/aspect-ratio: (\d+) ?\/ ?(\d+)/)!;
        const box = Number(across) / Number(down);
        const shape = (name: string) => {
          const { width, height } = PROTOCOLS.find((p) => p.name === name)!;
          return width / height;
        };
        for (const badge of ["Wi-Fi", "Z-Wave"]) expect(shape(badge)).toBeLessThan(box);
        for (const word of ["CoSS", "Matter", "Zigbee", "Bluetooth"]) {
          expect(shape(word)).toBeGreaterThan(box);
        }
      });

      it("draw the first, CoSS, smaller, since it carries the most ink", () => {
        expect(PROTOCOLS[0]!.name).toBe("CoSS");
        expect(rule(":first-child > .mark", media(PHONE))).toMatch(/scale: 0\.8;/);
      });

      it("and only there: from md each is its file's own size", () => {
        const wider = flat.replace(media(PHONE), "");
        expect(wider).not.toMatch(/object-fit|aspect-ratio|scale:/);
      });
    });
  });

  describe("the project's SCSS rules", () => {
    const source = readFileSync(SOURCE, "utf8").replace(/\/\/.*$/gm, "");

    it("uses logical properties only", () => {
      expect(source).not.toMatch(
        /(?<![-\w])(width|height|left|right|top|bottom|margin-(left|right|top|bottom)|padding-(left|right|top|bottom)):/,
      );
    });

    it("has no !important, no ID selector and no var() in a shorthand", () => {
      expect(source).not.toMatch(/!important/);
      expect(source).not.toMatch(/#[a-z][\w-]*\s*[{,]/i);
      expect(source).not.toMatch(
        /(?<![-\w])(font|background|border|transition|grid-area):[^;]*var\(/,
      );
    });
  });
});
