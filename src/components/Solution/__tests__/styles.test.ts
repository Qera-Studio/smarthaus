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

    // On the features' black, the lines are linen at a fifth (2026-12-19).
    test("draws them in linen on the features' black", () => {
      expect(rule(".features")).toMatch(
        /--solution-rule:\s*color-mix\(in srgb, var\(--brown-100\) 20%, transparent\)/,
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

    // Shivanshu, 2026-12-21: "no controls, no progress bar, nothing".
    test("lays a button over the pictures that draws nothing", () => {
      const stop = rule(".stop");
      expect(stop).toMatch(/position:\s*absolute/);
      expect(stop).toMatch(/inset:\s*0/);
      expect(stop).toMatch(/background:\s*none/);
      expect(stop).toMatch(/border:\s*0/);
      expect(stop).toMatch(/-webkit-tap-highlight-color:\s*transparent/);
    });

    test("keeps the pictures' order, and the button over them, inside their box", () => {
      expect(rule(".featureImage")).toMatch(/isolation:\s*isolate/);
      const layer = (selector: string) => Number(/z-index:\s*(\d+)/.exec(rule(selector))![1]);
      expect(rule(".featureImage img")).not.toMatch(/z-index/);
      expect(layer(".featureImage [data-top]")).toBeGreaterThan(0);
      expect(layer(".stop")).toBeGreaterThan(layer(".featureImage [data-top]"));
    });

    test("draws the button's ring round the pictures, where they cannot hide it", () => {
      expect(rule(".featureImage:has(:focus-visible)")).toMatch(
        /outline:\s*2px solid var\(--color-border-focus\)/,
      );
    });

    test("pins each feature's words to its foot, the icon at its head", () => {
      const feature = rule(".feature");
      expect(feature).toMatch(/flex-direction:\s*column/);
      expect(feature).toMatch(/justify-content:\s*space-between/);
      expect(feature).toMatch(/padding:\s*16px/);
    });

    test("gives each feature the band's black over the grid's lines", () => {
      expect(rule(".feature")).toMatch(/background-color:\s*var\(--brown-950\)/);
    });

    test("paints the picture's box dark while it arrives, as the band is", () => {
      expect(rule(".featureImage")).toMatch(/background-color:\s*var\(--brown-900\)/);
    });

    // The title 4px under the design's 24 (Shivanshu, 2026-11-15); its line
    // 14px at 70%, 8px under it (Shivanshu, 2026-12-21).
    test("sets a feature's title as a card heading over a 14px line at 70%, 8px below", () => {
      expect(rule(".featureTitle")).toMatch(/font-size:\s*var\(--heading-card\)/);
      expect(rule(".featureTitle")).toMatch(/font-weight:\s*var\(--heading-weight\)/);
      const text = rule(".featureText");
      expect(text).toMatch(/font-size:\s*var\(--font-size-sm\)/);
      expect(text).toMatch(/opacity:\s*0\.7/);
      expect(text).toMatch(/margin-block-start:\s*8px/);
    });

    // Shivanshu, 2026-12-21: smaller icons, each in a frame with only a line.
    test("sets a feature's icon in a 40px square with a line and no fill, the line turning with the ink", () => {
      const icon = rule(".icon");
      expect(icon).toMatch(/inline-size:\s*40px/);
      expect(icon).toMatch(/block-size:\s*40px/);
      expect(icon).toMatch(/place-items:\s*center/);
      expect(icon).toMatch(/border-width:\s*1px/);
      expect(icon).toMatch(/border-style:\s*solid/);
      expect(icon).toMatch(/border-color:\s*color-mix\(in srgb, currentcolor 20%, transparent\)/);
      expect(icon).not.toMatch(/background/);
    });

    // Shivanshu, 2026-12-21: the cards invert under a pointer.
    test("turns a feature over under a pointer only: linen with the black's ink", () => {
      const hover = media("(hover: hover)");
      expect(rule(".feature:hover", hover)).toMatch(/background-color:\s*var\(--brown-100\)/);
      expect(rule(".feature:hover", hover)).toMatch(/color:\s*var\(--brown-950\)/);
      expect(rule(".feature", hover)).toMatch(/transition-property:\s*background-color, color/);
      expect(rule(".feature", hover)).toMatch(/transition-duration:\s*var\(--duration-normal\)/);
      expect(() => rule(".feature:hover", outsideMedia())).toThrow(/no rule/);
      expect(rule(".feature", outsideMedia())).not.toMatch(/transition/);
    });

    test("leaves forced colours the system's own: nothing opts the features out", () => {
      expect(flat).not.toMatch(/forced-color-adjust/);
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

    // brown-900 (Shivanshu, 2026-12-21, after brown-800 from 2026-12-19).
    test("paints the dark box brown-900 and its words brown-100", () => {
      const slab = rule(".slab");
      expect(slab).toMatch(/background-color:\s*var\(--brown-900\)/);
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

    // The way to the packages beside the way to a visit (Shivanshu, 2026-12-20).
    test("sets its two buttons side by side at that end, or stacked and level where they do not fit", () => {
      const actions = rule(".slabActions", outsideMedia());
      expect(actions).toMatch(/display:\s*flex/);
      expect(actions).toMatch(/flex-wrap:\s*wrap/);
      expect(actions).toMatch(/justify-content:\s*flex-end/);
      expect(rule(".slabActions > *", outsideMedia())).toMatch(/flex:\s*1 0 auto/);
      expect(rule(".slabActions > *", md())).toMatch(/flex-grow:\s*0/);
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

  describe("under the hero", () => {
    test("sits 48px in on a desktop, as the design's grid does", () => {
      expect(rule(".body", lg())).toMatch(/padding-inline:\s*24px/);
    });

    // On the black, joined to the Works With band above (Shivanshu,
    // 2026-12-19): edge to edge, its grid in the page's column, and 32px more
    // than the band above closes with (Shivanshu, 2026-12-21).
    test("runs the features on the black from edge to edge, joined to the band above", () => {
      const features = rule(".features");
      expect(features).toMatch(/margin-inline:\s*calc\(50% - 50vw\)/);
      expect(features).toMatch(/padding-inline:\s*calc\(50vw - 50%\)/);
      expect(features).toMatch(/background-color:\s*var\(--brown-950\)/);
      expect(features).toMatch(/color:\s*var\(--color-text-inverse\)/);
      expect(features).toMatch(/padding-block:\s*32px 64px/);
    });

    test("closes the black 64px under the grid on a phone and 96px from md", () => {
      expect(rule(".features", outsideMedia())).toMatch(/padding-block:\s*32px 64px/);
      expect(rule(".features", md())).toMatch(/padding-block-end:\s*96px/);
    });

    test("sets the features' standfirst in the softer light ink, on the black", () => {
      expect(rule(".features .standfirst")).toMatch(/color:\s*var\(--brown-200\)/);
    });

    // And 96px below since 2026-12-21, before the contact card.
    test("rules the questions off as the About page does, 96px above", () => {
      const ruled = rule(".ruled");
      expect(ruled).toMatch(/margin-block:\s*96px/);
      expect(ruled).toMatch(/border-block-start-style:\s*solid/);
      expect(ruled).toMatch(/border-block-start-color:\s*var\(--color-border\)/);
    });

    test("sets the questions' title on the left half from lg, the answers on the right", () => {
      expect(rule(".pattern", lg())).toMatch(
        /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
      );
    });

    // Shivanshu, 2026-12-19: a button at the section's foot, on the title's side.
    test("sets the button at the section's foot under the title from lg, the answers beside both", () => {
      const foot = rule(".patternFoot", lg());
      expect(foot).toMatch(/grid-column:\s*1/);
      expect(foot).toMatch(/align-self:\s*end/);
      expect(rule(".rows", lg())).toMatch(/grid-row:\s*span 2/);
      expect(flat).not.toMatch(/\.textLink|text-decoration-line:\s*underline/);
    });

    test("drops the first answer's own rule under the section's", () => {
      expect(rule(".rows > :first-child")).toMatch(/border-block-start-width:\s*0/);
    });
  });
});
