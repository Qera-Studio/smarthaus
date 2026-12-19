import { compile } from "sass";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The solution page's stylesheet contract, on the compiled CSS (Figma
 * 4903:4464). jsdom applies no CSS Modules, so this is where the layout is
 * held: the picture on the screen's left half at full height, the five by
 * three grid with the picture two by two at its foot and the dark box beside
 * it, and the project's SCSS rules. e2e/solutions.spec.ts measures it drawn.
 */

const SOURCE = join(__dirname, "../Solution.module.scss");
const compiled = compile(SOURCE).css;
const css = compiled.slice(compiled.indexOf("@layer blocks {"));
// One line, single spaces: Sass breaks long values across lines.
const flat = css.replace(/\s+/g, " ");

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

/** The stylesheet with its @media blocks taken out: what a phone gets. */
function outsideMedia() {
  let out = flat;
  for (let start = out.indexOf("@media"); start !== -1; start = out.indexOf("@media")) {
    let depth = 0;
    let end = out.indexOf("{", start);
    for (; end < out.length; end += 1) {
      if (out[end] === "{") depth += 1;
      if (out[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    out = out.slice(0, start) + out.slice(end + 1);
  }
  return out;
}

const LG = "(min-width: 1024px)";
const MD = "(min-width: 768px)";
const lg = () => media(LG);
const xl = () => media("(min-width: 1280px)");
const md = () => media(MD);

describe("Solution.module.scss", () => {
  describe("the project's rules", () => {
    test("everything is in the blocks layer", () => {
      expect(css.trimStart().startsWith("@layer blocks")).toBe(true);
      expect(css.match(/@layer\s+\w+/g)).toEqual(["@layer blocks"]);
    });

    test("logical properties only: no left, right, top, bottom, width or height", () => {
      const declarations = flat.match(/[{;]\s*[a-z-]+\s*:/g) ?? [];
      const props = declarations.map((d) => d.replace(/[{;:\s]/g, ""));
      for (const banned of ["left", "right", "top", "bottom", "width", "height"]) {
        expect(props).not.toContain(banned);
      }
      expect(props.some((p) => /^(margin|padding)-(left|right|top|bottom)$/.test(p))).toBe(false);
    });

    test("no !important, and no ID selector", () => {
      expect(flat).not.toContain("!important");
      expect(flat).not.toMatch(/#[a-z][\w-]*\s*[{,]/i);
    });

    test("no var() inside a shorthand", () => {
      expect(flat).not.toMatch(
        /(?:^|[;{\s])(?:font|background|border|transition|grid-area):[^;}]*var\(/,
      );
    });

    test("colours come from tokens", () => {
      expect(readFileSync(SOURCE, "utf8")).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    });
  });

  describe("the hero", () => {
    test("stacks the picture over the copy on a phone", () => {
      expect(rule(".hero")).toMatch(/display:\s*grid/);
      expect(rule(".hero", outsideMedia())).not.toMatch(/grid-template-columns/);
    });

    test("puts the picture on the screen's left half from lg, the copy 64px beside it", () => {
      const hero = rule(".hero", lg());
      expect(hero).toMatch(/grid-template-columns:\s*50vw minmax\(0, 1fr\)/);
      expect(hero).toMatch(/column-gap:\s*64px/);
      expect(hero).toMatch(/align-items:\s*center/);
    });

    test("runs from the screen's own left edge, past the page's gutter", () => {
      expect(rule(".hero", lg())).toMatch(/margin-inline-start:\s*calc\(50% - 50vw\)/);
    });

    test("fills the screen under the contact bar, in small-viewport units", () => {
      expect(rule(".hero", lg())).toMatch(
        /min-block-size:\s*calc\(100svh - var\(--announce-block-size\)\)/,
      );
    });

    test("runs up under the nav at rest, as the design's picture does", () => {
      expect(rule(".page")).toMatch(
        /--solution-nav-over:\s*calc\(var\(--nav-rest-inset\) \+ var\(--nav-top-block-size\)\)/,
      );
      expect(rule(".hero", lg())).toMatch(
        /margin-block-start:\s*calc\(-1 \* var\(--solution-nav-over\)\)/,
      );
    });

    test("centres the copy on the screen, not on the box under the nav", () => {
      expect(rule(".copy", lg())).toMatch(/padding-block-start:\s*var\(--solution-nav-over\)/);
    });

    test("bleeds the picture to both edges on a phone, a 4:5 frame no taller than most of the screen", () => {
      const picture = rule(".picture");
      expect(picture).toMatch(/margin-inline:\s*calc\(50% - 50vw\)/);
      expect(picture).toMatch(/block-size:\s*min\(125vw, 75svh\)/);
    });

    test("stretches the picture to the hero's height from lg", () => {
      const picture = rule(".picture", lg());
      expect(picture).toMatch(/align-self:\s*stretch/);
      expect(picture).toMatch(/margin-inline:\s*0/);
    });

    test("clips the picture to its frame, cropped rather than stretched", () => {
      expect(rule(".picture")).toMatch(/overflow:\s*clip/);
      const image = rule(".pictureImage");
      expect(image).toMatch(/object-fit:\s*cover/);
      expect(image).toMatch(/inset:\s*0/);
      expect(image).toMatch(/inline-size:\s*100%/);
      expect(image).toMatch(/block-size:\s*100%/);
    });

    test("paints a ground while the picture arrives", () => {
      expect(rule(".picture")).toMatch(/background-color:\s*var\(--color-bg-muted\)/);
    });

    test("sets the title as the page heading and its line 24px on the design's 1.4", () => {
      const title = rule(".title");
      expect(title).toMatch(/font-size:\s*var\(--heading-page\)/);
      expect(title).toMatch(/font-weight:\s*var\(--heading-weight\)/);
      expect(rule(".lede", outsideMedia())).toMatch(/font-size:\s*var\(--font-size-lg\)/);
      expect(rule(".lede", xl())).toMatch(/font-size:\s*var\(--font-size-xl\)/);
      expect(rule(".lede")).toMatch(/line-height:\s*1\.4/);
    });

    test("keeps the title and its line 8px apart", () => {
      expect(rule(".copy")).toMatch(/gap:\s*8px/);
    });
  });

  describe("the feature grid", () => {
    test("is one column on a phone", () => {
      expect(rule(".grid")).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\)/);
    });

    test("is two from md, the box filling the gap beside the ninth feature", () => {
      const grid = rule(".grid", md());
      expect(grid).toMatch(/grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
      expect(grid).toMatch(/grid-auto-flow:\s*row dense/);
    });

    test("is five from lg, each row at least the design's 260px", () => {
      const grid = rule(".grid", lg());
      expect(grid).toMatch(/grid-template-columns:\s*repeat\(5, minmax\(0, 1fr\)\)/);
      expect(grid).toMatch(/grid-auto-rows:\s*minmax\(16\.25rem, auto\)/);
    });

    test("draws its hairlines as its own gaps over its ground, ink at half strength", () => {
      const grid = rule(".grid");
      expect(grid).toMatch(/gap:\s*1px/);
      expect(grid).toMatch(/background-color:\s*var\(--solution-rule\)/);
      expect(grid).toMatch(/border-color:\s*var\(--solution-rule\)/);
      expect(grid).toMatch(/border-width:\s*1px/);
      expect(rule(".page")).toMatch(
        /--solution-rule:\s*color-mix\(in srgb, var\(--brown-950\) 50%, transparent\)/,
      );
    });

    test("puts the picture two by two at the bottom left from lg", () => {
      const image = rule(".featureImage", lg());
      expect(image).toMatch(/grid-column:\s*1\s*\/\s*span 2/);
      expect(image).toMatch(/grid-row:\s*2\s*\/\s*span 2/);
    });

    test("puts the dark box across the bottom row's last two from lg", () => {
      const slab = rule(".slab", lg());
      expect(slab).toMatch(/grid-column:\s*4\s*\/\s*span 2/);
      expect(slab).toMatch(/grid-row:\s*3/);
    });

    test("puts the picture across the grid's foot from md, square on a phone", () => {
      expect(rule(".featureImage", md())).toMatch(/grid-column:\s*1\s*\/\s*-1/);
      expect(rule(".featureImage")).toMatch(/aspect-ratio:\s*1/);
    });

    test("crops the features' picture to its box", () => {
      expect(rule(".featureImage")).toMatch(/overflow:\s*clip/);
      expect(rule(".featureImage img")).toMatch(/object-fit:\s*cover/);
    });

    test("pins each feature's words to its foot, the icon at its head", () => {
      const feature = rule(".feature");
      expect(feature).toMatch(/flex-direction:\s*column/);
      expect(feature).toMatch(/justify-content:\s*space-between/);
      expect(feature).toMatch(/padding:\s*16px/);
    });

    test("gives each feature the page's ground over the grid's lines", () => {
      expect(rule(".feature")).toMatch(/background-color:\s*var\(--color-bg-canvas\)/);
    });

    // 4px under the design's 24 over 20 (Shivanshu, 2026-11-15).
    test("sets a feature's title as a card heading over a 16px line", () => {
      expect(rule(".featureTitle")).toMatch(/font-size:\s*var\(--heading-card\)/);
      expect(rule(".featureText")).toMatch(/font-size:\s*var\(--font-size-base\)/);
      expect(rule(".featureTitle")).toMatch(/font-weight:\s*var\(--heading-weight\)/);
    });

    test("keeps those sizes at every width, with no step up on a wide screen", () => {
      for (const block of [xl(), lg(), md()]) {
        for (const selector of [".featureTitle", ".featureText", ".slabText"]) {
          expect(() => rule(selector, block)).toThrow(/no rule/);
        }
      }
    });

    test("sets the dark box's line 20px, as a feature's title", () => {
      expect(rule(".slabText")).toMatch(/font-size:\s*var\(--font-size-lg\)/);
    });

    test("sets the section's heading as every section's", () => {
      expect(rule(".heading")).toMatch(/font-size:\s*var\(--heading-section\)/);
    });

    test("sets the standfirst 16px, so it never sits under the features' lines", () => {
      expect(rule(".standfirst")).toMatch(/font-size:\s*var\(--font-size-base\)/);
    });

    test("never lets the icon shrink", () => {
      expect(rule(".icon")).toMatch(/flex:\s*none/);
    });

    test("paints the dark box brown-950 and its words brown-100", () => {
      const slab = rule(".slab");
      expect(slab).toMatch(/background-color:\s*var\(--brown-950\)/);
      expect(slab).toMatch(/color:\s*var\(--brown-100\)/);
    });

    // Shivanshu, 2026-11-15 (second pass): the line top left, left aligned,
    // and the button bottom right.
    test("puts the dark box's line at its top and the button at its foot", () => {
      const slab = rule(".slab");
      expect(slab).toMatch(/flex-direction:\s*column/);
      expect(slab).toMatch(/justify-content:\s*space-between/);
    });

    test("sends the button to the box's end, and the line back to its start", () => {
      expect(rule(".slab")).toMatch(/align-items:\s*flex-end/);
      expect(rule(".slabText")).toMatch(/align-self:\s*flex-start/);
    });

    test("leaves the line's text at the start, never aligned to the end", () => {
      expect(rule(".slab")).not.toMatch(/text-align/);
      expect(rule(".slabText")).not.toMatch(/text-align/);
    });

    test("aligns by start and end, not left and right, so it follows the page's direction", () => {
      expect(rule(".slab")).not.toMatch(/:\s*(?:left|right)\b/);
      expect(rule(".slabText")).not.toMatch(/:\s*(?:left|right)\b/);
    });
  });

  // Shivanshu, 2026-11-16: visit, install, maintain, under the features.
  describe("the process", () => {
    test("opens 96px under the features, as the features open under what is above", () => {
      expect(rule(".process")).toMatch(/padding-block-start:\s*96px/);
    });

    // 2026-12-12: section titles sit at the start; only the closing bands centre.
    test("keeps its heading and its line at the start", () => {
      expect(flat).not.toContain(".centred");
      expect(rule(".intro")).not.toMatch(/text-align:\s*center/);
    });

    test("stacks its cards in one column on a phone", () => {
      expect(rule(".steps")).toMatch(/display:\s*grid/);
      expect(rule(".steps", outsideMedia())).not.toMatch(/grid-template-columns/);
    });

    test("sets them three across from md", () => {
      expect(rule(".steps", md())).toMatch(
        /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/,
      );
    });

    test("keeps 16px between the cards", () => {
      expect(rule(".steps")).toMatch(/gap:\s*16px/);
    });

    test("takes the list's markers off itself: the reset only does for role=list", () => {
      expect(rule(".steps")).toMatch(/list-style:\s*none/);
    });

    test("frames each card in the grid's own hairline, on the page's ground", () => {
      const step = rule(".step");
      expect(step).toMatch(/border-style:\s*solid/);
      expect(step).toMatch(/border-width:\s*1px/);
      expect(step).toMatch(/border-color:\s*var\(--solution-rule\)/);
      expect(step).toMatch(/background-color:\s*var\(--color-bg-canvas\)/);
    });

    test("puts the drawing at a card's head and the words at its foot, on a phone", () => {
      const step = rule(".step", outsideMedia());
      expect(step).toMatch(/display:\s*flex/);
      expect(step).toMatch(/flex-direction:\s*column/);
      expect(step).toMatch(/justify-content:\s*space-between/);
      expect(step).toMatch(/gap:\s*32px/);
    });

    test("shares the drawings' row and the words' row across the cards from md, so titles start level", () => {
      const step = rule(".step", md());
      expect(step).toMatch(/display:\s*grid/);
      expect(step).toMatch(/grid-row:\s*span 2/);
      expect(step).toMatch(/grid-template-rows:\s*subgrid/);
    });

    test("keeps the card's own 32px between its rows, not the list's 16px", () => {
      // A subgrid takes its parent's gap unless it sets its own.
      expect(rule(".step", outsideMedia())).toMatch(/(?:^|[;\s])gap:\s*32px/);
    });

    // Shivanshu, 2026-11-16: 16px, down from 32.
    test("pads a card 16px at every width, with no step up on a wide screen", () => {
      expect(rule(".step", outsideMedia())).toMatch(/padding:\s*16px/);
      for (const query of [md(), lg(), xl()]) {
        expect(query.match(/\.step\s*\{[^}]*\}/g)?.join(" ") ?? "").not.toMatch(/padding/);
      }
    });

    test("centres the drawing by its margins, in the flex column and the grid alike", () => {
      expect(rule(".drawing")).toMatch(/margin-inline:\s*auto/);
      expect(rule(".drawing")).not.toMatch(/align-self/);
    });

    test("leaves the words at the start: nothing in a card is centred but the drawing", () => {
      expect(rule(".step")).not.toMatch(/align-items:\s*center/);
      expect(rule(".step")).not.toMatch(/text-align/);
      expect(rule(".stepTitle")).not.toMatch(/text-align/);
      expect(rule(".stepText")).not.toMatch(/text-align/);
    });

    test("draws it large, but never wider than its card", () => {
      const drawing = rule(".drawing");
      expect(drawing).toMatch(/inline-size:\s*min\(100%, 20rem\)/);
      const layer = rule(".drawing img");
      expect(layer).toMatch(/inline-size:\s*100%/);
      expect(layer).toMatch(/block-size:\s*auto/);
    });

    // Its layers in one cell, painted in order, so at rest they are the one
    // drawing (2026-12-19).
    test("stacks the drawing's layers in one cell", () => {
      expect(rule(".drawing")).toMatch(/display:\s*grid/);
      expect(rule(".drawing img")).toMatch(/grid-area:\s*1\s*\/\s*1/);
      expect(rule(".drawing img")).not.toMatch(/position|z-index/);
    });

    test("sets a step's title as a card heading over a 16px line in the softer ink", () => {
      const title = rule(".stepTitle");
      expect(title).toMatch(/font-size:\s*var\(--heading-card\)/);
      expect(title).toMatch(/font-weight:\s*var\(--heading-weight\)/);
      const text = rule(".stepText");
      expect(text).toMatch(/font-size:\s*var\(--font-size-base\)/);
      expect(text).toMatch(/color:\s*var\(--color-text-secondary\)/);
    });
  });

  // Turned over under a pointer, and the drawings' parts float (Shivanshu,
  // 2026-12-19). e2e/solutions.spec.ts measures the colours drawn.
  describe("under a pointer", () => {
    const hover = () => media("(hover: hover) {");
    const motion = () => media("(hover: hover) and (prefers-reduced-motion: no-preference)");

    test("turns a feature's box and a process card brown-900, their words brown-100", () => {
      const turned = rule(".feature:hover, .step:hover", hover());
      expect(turned).toMatch(/background-color:\s*var\(--brown-900\)/);
      expect(turned).toMatch(/color:\s*var\(--brown-100\)/);
      expect(rule(".step:hover .stepText", hover())).toMatch(/color:\s*var\(--brown-100\)/);
    });

    test("turns the drawing over with its card, keeping the bronze's hue", () => {
      expect(rule(".step:hover img", hover())).toMatch(
        /filter:\s*invert\(1\) hue-rotate\(180deg\)/,
      );
    });

    test("only where a pointer hovers: a tap would leave a card turned over", () => {
      expect(outsideMedia()).not.toMatch(/:hover/);
      expect(outsideMedia()).not.toMatch(/brown-900/);
    });

    test("floats the four moving parts, and only while the card is under the pointer", () => {
      const parts = rule(
        ".drawing :is([data-part=plan], [data-part=badge], [data-part=floors], [data-part=plane])",
        motion(),
      );
      expect(parts).toMatch(/animation-name:\s*process-float/);
      expect(parts).toMatch(/animation-iteration-count:\s*infinite/);
      expect(parts).toMatch(/animation-play-state:\s*paused/);
      expect(rule(".step:hover [data-part]", motion())).toMatch(/animation-play-state:\s*running/);
      expect(flat).toMatch(
        /@keyframes process-float \{ 50% \{ translate: 0 var\(--process-float\); \} \}/,
      );
    });

    test("never floats under reduced motion: every animation sits in the gate", () => {
      const animated = [...flat.matchAll(/animation-name:\s*process-float/g)].length;
      const gated = [...motion().matchAll(/animation-name:\s*process-float/g)].length;
      expect(gated).toBe(1);
      expect(animated).toBe(gated);
    });
  });

  describe("under the hero", () => {
    test("sits 48px in on a desktop, as the design's grid does", () => {
      expect(rule(".body", lg())).toMatch(/padding-inline:\s*24px/);
    });

    test("opens the features 96px under the hero", () => {
      expect(rule(".features")).toMatch(/padding-block-start:\s*96px/);
    });

    test("rules the questions off as the About page does, 96px above", () => {
      const ruled = rule(".ruled");
      expect(ruled).toMatch(/margin-block-start:\s*96px/);
      expect(ruled).toMatch(/border-block-start-style:\s*solid/);
      expect(ruled).toMatch(/border-block-start-color:\s*var\(--color-border\)/);
    });

    test("sets the questions' title on the left half from lg, the answers on the right", () => {
      expect(rule(".pattern", lg())).toMatch(
        /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
      );
    });

    test("drops the first answer's own rule under the section's", () => {
      expect(rule(".rows > :first-child")).toMatch(/border-block-start-width:\s*0/);
    });
  });
});
