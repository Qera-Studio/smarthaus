import { compile } from "sass";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The six cards' stylesheet, on the compiled CSS: jsdom applies none of it.
 * What is measured in a browser is in e2e/bento.spec.ts.
 */

const css = compile(join(__dirname, "../Bento.module.scss")).css;

/** What the sheet says inside a media query, and what it says outside all of them. */
const within = (query: string) =>
  [...css.matchAll(/@media \(([^{]+)\) \{([\s\S]*?)\n {2}\}/g)]
    .filter((match) => match[1] === query)
    .map((match) => match[2])
    .join("\n");
const md = within("min-width: 768px");
const lg = within("min-width: 1024px");
const base = css.replace(/@media \([^{]+\) \{[\s\S]*?\n {2}\}/g, "");

function rule(selector: string, sheet = base) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const all = [...sheet.matchAll(new RegExp(`(?:^|[};\\s])${escaped}\\s*\\{([^}]*)\\}`, "gm"))];
  if (!all.length) throw new Error(`no rule for ${selector}`);
  return all.map((match) => match[1]).join("\n");
}

describe("Bento.module.scss", () => {
  describe("the section", () => {
    test("adds 64px to its neighbours' 96 from lg, for 160 as drawn, and nothing below", () => {
      expect(rule(".bento", lg)).toMatch(/padding-block:\s*64px/);
      expect(base).not.toMatch(/\.bento\s*\{/);
    });

    test("sets its title and its line as the hardware's above it, value for value", () => {
      const hardware = compile(join(__dirname, "../../Hardware/Hardware.module.scss")).css;
      for (const [own, theirs] of [
        [".lead", ".lead"],
        [".heading", ".leadHeading"],
        [".line", ".leadBody"],
      ] as const)
        expect(rule(own)).toBe(rule(theirs, hardware));
    });
  });

  describe("the grid", () => {
    test("is one column on a phone, 16px between the cards", () => {
      expect(rule(".grid")).toMatch(/gap:\s*16px/);
      expect(rule(".grid")).not.toMatch(/grid-template/);
    });

    test("is two across from md, the wide cards the whole row", () => {
      expect(rule(".grid", md)).toMatch(/grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
      expect(rule(".licence", md)).toMatch(/grid-column:\s*span 2/);
    });

    test("is the design's three rows from lg: wide and narrow, narrow and wide, two halves", () => {
      const columns = rule(".grid", lg).replace(/\s+/g, " ");
      const parts = [...columns.matchAll(/minmax\(0, (\d+)fr\)/g)].map((m) => Number(m[1]));
      expect(parts).toEqual([304, 353, 353, 304]);
      expect(rule(".licence", lg)).toMatch(/grid-column:\s*span 3/);
      expect(rule(".demo", lg)).toMatch(/grid-column:\s*span 2/);
      // Three of the four columns and one, twice, then two and two: whole rows.
      expect(3 + 1 + 1 + 3 + 2 + 2).toBe(3 * parts.length);
    });

    test("gives a card the design's 275px only once it has a neighbour to match", () => {
      expect(rule(".card", md)).toMatch(/min-block-size:\s*17\.1875rem/);
      expect(rule(".card")).not.toMatch(/block-size/);
    });
  });

  describe("a card", () => {
    test("has square corners, no frame and no shadow, and cuts what runs past it", () => {
      expect(css).not.toMatch(/border-radius|box-shadow|border:/);
      expect(rule(".card")).toMatch(/overflow:\s*clip/);
    });

    test("keeps its colours under forced colours, whose text would sit on its gradients", () => {
      expect(rule(".card")).toMatch(/forced-color-adjust:\s*none/);
    });

    test("mirrors by the page's sign and by logical sides, never by a physical one", () => {
      const gradients = css.match(/linear-gradient\(\s*[^,]+/g)!;
      expect(gradients.length).toBeGreaterThanOrEqual(4);
      for (const gradient of gradients)
        expect(gradient).toMatch(/calc\(90deg \* var\(--inline-sign\)\)|to bottom/);
      expect(css).not.toMatch(/(^|[\s;{])(left|right|width|height|margin-left|padding-right):/m);
    });
  });

  describe("the words", () => {
    test("the title takes the heading system's weight, 8px under the design's size", () => {
      expect(rule(".title")).toMatch(/font-weight:\s*(500|var\(--)/);
      expect(rule(".title")).toMatch(/font-size:\s*calc\(clamp\(\S+ 4\.45vw, 4rem\) - 0\.5rem\)/);
      // "team" beside the 1 is a title too.
      expect(rule(".word")).toMatch(/font-size:\s*calc\(var\(--type-h1\) - 0\.5rem\)/);
    });

    test("the digits are Manrope in both languages, fading into their card", () => {
      const figure = rule(".figure");
      expect(figure).toMatch(/font-family:\s*var\(--font-sans\)/);
      expect(figure).toMatch(/background-clip:\s*text/);
      // Its last colour is the card's own, so the foot is gone rather than cut.
      const ground = rule(".narrow").match(/background-color:\s*(var\([^)]+\))/)![1]!;
      expect(figure.replace(/\s+/g, " ")).toContain(`${ground} 98%`);
    });

    test("the digits never run out of a narrow card, whatever its width", () => {
      expect(rule(".figure")).toMatch(/font-size:\s*min\(15\.25rem, 88cqi\)/);
      expect(rule(".card")).toMatch(/container-type:\s*inline-size/);
    });
  });

  describe("the SIRA emblem", () => {
    const emblem = () => rule(".licence::after");

    test("is his file, drawn as decoration by the stylesheet", () => {
      const file = emblem().match(/mask-image:\s*url\("(.+?)"\)/)![1]!;
      expect(existsSync(join(process.cwd(), "public", file))).toBe(true);
      expect(emblem()).toMatch(/content:\s*""/);
    });

    test("is his round emblem alone: no wordmark, no picture inside, no embedded data", () => {
      const svg = readFileSync(join(process.cwd(), "public/bento/sira.svg"), "utf8");
      expect(svg).not.toMatch(/<(image|text|metadata|script|foreignObject)\b|base64/i);
      expect(svg.length).toBeLessThan(60_000);
    });

    // Shivanshu, 2026-12-21: wider words, not a smaller card. The narrower the
    // phone, the more lines they took before; e2e/bento.spec.ts has the heights.
    test("keeps its card's old height on a phone, and the row's from md", () => {
      expect(rule(".licence", within("max-width: 767px"))).toMatch(
        /min-block-size:\s*calc\(26\.75rem - 55vw\)/,
      );
      expect(rule(".licence")).not.toMatch(/min-block-size/);
      expect(rule(".card", md)).toMatch(/min-block-size:\s*17\.1875rem/);
    });

    // Shivanshu, 2026-12-21: over it on a phone, clear of it from md.
    test("has the title and the text end before it from md, and never below", () => {
      const ends = /\.licence \.title,\s*\.licence \.text \{\s*max-inline-size: min\(45rem, 72%\)/;
      expect(md).toMatch(ends);
      expect(base).not.toMatch(ends);
      // The text's own measure is all that holds it below md.
      expect(rule(".text")).toMatch(/max-inline-size:\s*37rem/);
    });

    test("takes no press, and stands in one place at every width", () => {
      expect(emblem()).toMatch(/pointer-events:\s*none/);
      expect(emblem()).toMatch(/inset-inline-end:\s*-5\.125rem/);
      for (const sheet of [md, lg]) expect(sheet).not.toContain(".licence::after");
    });

    // Its light is what the words cross, so its strongest is pinned: at 0.26
    // the text over it falls under 4.5:1 (measured at 360px).
    test("is a fifth of the card's ink at its strongest, and gone before its far side", () => {
      const strengths = [...emblem().matchAll(/rgba\([^)]*?([\d.]+)\)/g)].map((m) => Number(m[1]));
      expect(strengths).toEqual([0.2, 0]);
      expect(emblem()).toMatch(/rgba\([^)]*, 0\) 73%/);
    });
  });

  describe("the drawings", () => {
    test("the lock's stop is its whole card, whose edge would cut a ring round the drawing", () => {
      expect(rule(".lockIn .lock")).toMatch(/position:\s*static/);
      expect(rule(".villa")).not.toMatch(/position:/);
    });

    test("the padlock stands at three quarters on the middle of its disc, in both copies", () => {
      for (const file of ["encrypted-link.svg", "encrypted-link-still.svg"]) {
        const svg = readFileSync(join(process.cwd(), "public/bento", file), "utf8");
        const [x, y] = svg.match(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="42\.99"/)!.slice(1) as [
          string,
          string,
        ];
        const [, lock] = svg.split(
          `<g transform="translate(${x} ${y}) scale(.75) translate(-${x} -${y})">`,
        );
        // The lock alone: its body, shackle and keyhole, and nothing after it.
        expect(lock!.match(/<(polygon|polyline|line)\b/g)!.length).toBeLessThan(20);
        expect(lock!.trim().endsWith("</g>\n</svg>")).toBe(true);
      }
    });
  });

  describe("the demo's link", () => {
    test("covers its whole card, the only one that does", () => {
      expect(rule(".cta::after")).toMatch(/position:\s*absolute/);
      expect(rule(".cta::after")).toMatch(/inset:\s*0/);
      expect(rule(".card")).toMatch(/position:\s*relative/);
      expect(rule(".cta")).not.toMatch(/position:/);
    });

    test("rings the card inside its edge, which the card would cut outside", () => {
      const ring = rule(".cta:focus-visible::after");
      expect(ring).toMatch(/outline:\s*2px solid var\(--color-border-focus\)/);
      expect(ring).toMatch(/outline-offset:\s*-6px/);
    });

    test("underlines under a pointer only, never left on after a tap", () => {
      expect(css).toMatch(/@media \(hover: hover\) \{\s*\.demo:hover \.cta \{/);
      expect(base).not.toMatch(/:hover/);
    });
  });
});
