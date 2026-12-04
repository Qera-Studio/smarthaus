import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "sass";

/**
 * The stylesheet's contract, checked on the compiled CSS. jsdom applies no
 * CSS Modules, so the unit tests for the components cannot see any of this,
 * and each rule here is one the effect or the site depends on:
 *
 * - the canvas is transparent until data-ready, so the CSS ground is the
 *   first paint and there is never a black flash;
 * - touch-action keeps vertical scroll and pinch zoom (WCAG 1.4.4) while
 *   the sideways drag feeds the field;
 * - the ground carries a hint of brown-800 from CSS, so every gated state
 *   still reads as the design;
 * - the project's SCSS rules: blocks layer, logical properties, tokens, no
 *   !important, no ID selectors.
 */

// The @use of _variables.scss emits the layer order first; this file's own
// rules start at its @layer block.
const compiled = compile(join(__dirname, "../FluidHero.module.scss")).css;
const css = compiled.slice(compiled.indexOf("@layer blocks {"));

/** The declarations of the first rule whose selector matches. */
function rule(selector: RegExp) {
  const match = css.match(new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

describe("FluidHero.module.scss", () => {
  test("everything is in the blocks layer", () => {
    expect(css.trimStart().startsWith("@layer blocks")).toBe(true);
    expect(css.match(/@layer\s+\w+/g)).toEqual(["@layer blocks"]);
  });

  test("the canvas is hidden until the section is ready", () => {
    const canvas = rule(/\.canvas/);
    expect(canvas).toMatch(/opacity:\s*0\b/);
    expect(canvas).toMatch(/pointer-events:\s*none/);
    expect(canvas).toMatch(/position:\s*absolute/);
    const ready = rule(/\.hero\[data-ready\]\s+\.canvas/);
    expect(ready).toMatch(/opacity:\s*1\b/);
  });

  test("the canvas fades in on the duration and easing tokens, as longhands", () => {
    const canvas = rule(/\.canvas/);
    expect(canvas).toMatch(/transition-property:\s*opacity/);
    expect(canvas).toMatch(/transition-duration:\s*var\(--duration-slow\)/);
    expect(canvas).toMatch(/transition-timing-function:\s*var\(--ease-out\)/);
    expect(canvas).not.toMatch(/\btransition:/);
  });

  test("the section keeps vertical scroll and pinch zoom under a finger", () => {
    expect(rule(/\.hero/)).toMatch(/touch-action:\s*pan-y pinch-zoom/);
  });

  test("the static ground is a pool of the ink token on the same bleed box", () => {
    const ground = rule(/\.hero::before/);
    expect(ground).toMatch(/background-image:\s*radial-gradient\(/);
    expect(ground).toMatch(
      /color-mix\(in srgb, var\(--brown-700\) var\(--hero-ground-ink\), transparent\)/,
    );
    expect(ground).toMatch(/inset-block:\s*calc\(-1 \* var\(--hero-bleed-block\)\)/);
    expect(ground).toMatch(/inset-inline:\s*calc\(50% - 50vw\)/);
    expect(ground).toMatch(/z-index:\s*var\(--hero-behind\)/);
    expect(rule(/\.hero/)).toMatch(/position:\s*relative/);
    // No ground on the section itself: it would hide the canvas underneath.
    expect(rule(/\.hero/)).not.toMatch(/background/);
  });

  test("the dot grid is square dots of the ink token, over the canvas and under the copy", () => {
    const dots = rule(/\.hero::after/);
    // A conic gradient's top-left quadrant is a square; a radial one is a dot.
    expect(dots).toMatch(
      /background-image:\s*conic-gradient\(at var\(--hero-dot-size\) var\(--hero-dot-size\), transparent 75%,/,
    );
    expect(dots).toMatch(
      /color-mix\(in srgb, var\(--brown-700\) var\(--hero-dot-ink\), transparent\) 0\)/,
    );
    expect(dots).toMatch(/background-size:\s*var\(--hero-dot-pitch\) var\(--hero-dot-pitch\)/);
    // ::after at the canvas's level paints after it, so the liquid never
    // covers the grid; .inner is positioned, so the copy paints over both.
    expect(dots).toMatch(/z-index:\s*var\(--hero-behind\)/);
    expect(dots).toMatch(/pointer-events:\s*none/);
    // The section's height, not the bleed: it fades at both edges instead.
    expect(dots).toMatch(/inset-block:\s*0\b/);
    expect(dots).toMatch(/inset-inline:\s*calc\(50% - 50vw\)/);
    expect(dots).toMatch(/mask-image:\s*linear-gradient\(to bottom, transparent,/);
    const hero = rule(/\.hero/);
    expect(hero).toMatch(/--hero-dot-size:\s*2px/);
    expect(hero).toMatch(/--hero-dot-pitch:\s*24px/);
    expect(hero).toMatch(/--hero-dot-ink:\s*18%/);
  });

  test("the canvas bleeds past the section and sits under every in-flow box", () => {
    const canvas = rule(/\.canvas/);
    expect(canvas).toMatch(/inset-block-start:\s*calc\(-1 \* var\(--hero-bleed-block\)\)/);
    expect(canvas).toMatch(/inset-inline-start:\s*calc\(50% - 50vw\)/);
    // A replaced element does not stretch to its insets: the size is stated.
    // Measured 2026-09-28: without it the canvas stayed 300x150 and the
    // backing-store resize and the ResizeObserver chased each other.
    expect(canvas).toMatch(/inline-size:\s*100vw/);
    // _reset.scss caps replaced elements at 100% of their container.
    expect(canvas).toMatch(/max-inline-size:\s*none/);
    expect(canvas).toMatch(/block-size:\s*calc\(100% \+ 2 \* var\(--hero-bleed-block\)\)/);
    expect(canvas).toMatch(/z-index:\s*var\(--hero-behind\)/);
    expect(rule(/\.hero/)).toMatch(/--hero-behind:\s*-1/);
    // Not an isolated stacking context: that would trap the negative level
    // inside the section and paint the overhang over the next section.
    expect(rule(/\.hero/)).not.toMatch(/isolation/);
    expect(rule(/\.inner/)).toMatch(/position:\s*relative/);
  });

  test("fills the viewport under the nav on both layouts", () => {
    const hero = rule(/\.hero/);
    expect(hero).toMatch(/min-block-size:\s*calc\(\s*100svh - var\(--nav-bar-block-size\)/);
    expect(hero).toMatch(/env\(safe-area-inset-bottom\)/);
    expect(css).toMatch(
      /@media \(min-width: 1024px\)[^}]*\{[^}]*min-block-size:\s*calc\(100svh - var\(--hero-nav-block\)\)/,
    );
    expect(css).not.toMatch(/100vh|100dvh/);
  });

  test("uses logical properties only", () => {
    // Declarations only: a media query's (min-width: ...) is not a property.
    // (?<![-\w]) so line-height and border-top-width do not count as
    // physical `height` or `top`.
    const declarations = css.replace(/@media[^{]*/g, "");
    expect(declarations).not.toMatch(/(?<![-\w])(padding|margin)-(left|right|top|bottom)\s*:/);
    expect(declarations).not.toMatch(/(?<![-\w])(min-|max-)?(width|height)\s*:/);
    expect(declarations).not.toMatch(/(?<![-\w])(left|right|top|bottom)\s*:/);
  });

  test("has no !important and no ID selectors", () => {
    expect(css).not.toContain("!important");
    expect(css).not.toMatch(/#[a-z][\w-]*\s*[{,]/i);
  });

  test("puts no var() inside a shorthand", () => {
    for (const shorthand of ["font", "background", "border", "transition", "grid-area"]) {
      const uses = css.match(new RegExp(`(^|[;{\\s])${shorthand}\\s*:[^;]*var\\(`, "gm")) ?? [];
      expect(uses).toEqual([]);
    }
  });

  test("keeps the primary CTA style the villa hero had, so the button does not change", () => {
    const primary = rule(/\.primary/);
    expect(primary).toMatch(/background-color:\s*var\(--color-bg-inverse-strong\)/);
    expect(primary).toMatch(/color:\s*var\(--color-text-inverse\)/);
    expect(css).toMatch(/\.primary:hover/);
    expect(css).toMatch(/\.primary:focus-visible/);
  });

  test("the secondary CTA is the primary's box, outlined, and fills on hover", () => {
    const secondary = rule(/\.secondary/);
    expect(secondary).toMatch(/background-color:\s*transparent/);
    expect(secondary).toMatch(/border-color:\s*var\(--color-bg-inverse-strong\)/);
    expect(secondary).toMatch(/color:\s*var\(--color-text-primary\)/);
    expect(secondary).toMatch(/border-radius:\s*0/);
    const hover = rule(/\.secondary:hover/);
    expect(hover).toMatch(/background-color:\s*var\(--color-bg-inverse-strong\)/);
    expect(hover).toMatch(/color:\s*var\(--color-text-inverse\)/);
    expect(css).toMatch(/\.secondary:focus-visible/);
  });

  test("the rating pill is square and outlined in the 3:1 border token, with no fill", () => {
    const rating = rule(/\.rating/);
    expect(rating).toMatch(/border-radius:\s*0/);
    expect(rating).toMatch(/border-style:\s*solid/);
    expect(rating).toMatch(/border-color:\s*var\(--color-border-input\)/);
    expect(rating).not.toMatch(/background/);
  });

  test("the CTAs are one size: grid tracks of equal width, stacked below the small breakpoint", () => {
    const ctas = rule(/\.ctas/);
    expect(ctas).toMatch(/display:\s*grid/);
    expect(ctas).not.toMatch(/grid-auto-flow/);
    expect(css).toMatch(
      /@media \(min-width: 480px\)[^{]*\{[^}]*\.ctas\s*\{[^}]*grid-auto-flow:\s*column;[^}]*grid-auto-columns:\s*1fr/,
    );
    // Each button centres its label in the shared width.
    expect(rule(/\.primary/)).toMatch(/justify-content:\s*center/);
    expect(rule(/\.secondary/)).toMatch(/justify-content:\s*center/);
    // A ghost: no underline, however the link is styled elsewhere.
    expect(rule(/\.secondary/)).toMatch(/text-decoration:\s*none/);
  });

  test("the closing paragraph carries the auto margin, so the copy stays centred", () => {
    expect(rule(/\.note/)).toMatch(/margin-block-start:\s*auto/);
    expect(rule(/\.byline/)).not.toMatch(/margin-block-start:\s*auto/);
  });

  test("keeps the copy's type on the display and body tokens", () => {
    expect(rule(/\.title/)).toMatch(/font-size:\s*var\(--type-display\)/);
    expect(rule(/\.lede/)).toMatch(/font-size:\s*var\(--type-body-lg\)/);
    expect(rule(/\.title/)).toMatch(/text-wrap:\s*balance/);
  });
});

describe("the class registry", () => {
  // Every `styles.x` the components read exists in the stylesheet, and every
  // class the stylesheet defines is read by a component. The strict proxy in
  // __mocks__ only rejects impossible keys; this is the registry check it
  // leaves room for.
  const used = new Set<string>();
  for (const file of ["FluidHero.tsx", "FluidCanvas.tsx"]) {
    const source = readFileSync(join(__dirname, "..", file), "utf8");
    for (const match of source.matchAll(/styles\.(\w+)/g)) used.add(match[1] ?? "");
  }
  const defined = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1] ?? ""));

  test("every class a component reads is defined", () => {
    for (const name of used) expect(defined).toContain(name);
  });

  test("every class the stylesheet defines is read by a component", () => {
    for (const name of defined) expect(used).toContain(name);
  });

  test("the components read the classes the section is built from", () => {
    expect([...used].sort()).toEqual(
      [
        "byline",
        "canvas",
        "copy",
        "ctas",
        "hero",
        "inner",
        "lede",
        "note",
        "primary",
        "rating",
        "secondary",
        "title",
      ].sort(),
    );
  });
});

describe("motion", () => {
  test("declares no animation: the only motion is the canvas fade, a transition", () => {
    expect(css).not.toMatch(/animation/);
    expect(css).not.toMatch(/@keyframes/);
    // The canvas fade and the two CTAs' colour changes.
    expect(css.match(/transition-property/g)).toHaveLength(3);
  });

  test("the fade is short enough that the reduced-motion reset is the only opt-out needed", () => {
    // _reset.scss zeroes every transition duration under reduced motion; the
    // canvas never mounts there anyway. Nothing here overrides that.
    expect(css).not.toMatch(/prefers-reduced-motion/);
  });
});

describe("tokens", () => {
  // A var() whose token does not exist is not an error anywhere: the
  // declaration is dropped at computed-value time, silently. So every token
  // the stylesheet reads is checked against where tokens are defined.
  const variables = ["_variables", "_tokens"]
    .map((name) => readFileSync(join(__dirname, `../../../styles/${name}.scss`), "utf8"))
    .join("\n");
  const local = new Set([...css.matchAll(/^\s*(--hero-[\w-]+):/gm)].map((m) => m[1]));
  const read = [...new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1] ?? ""))];

  test("reads at least the tokens the design depends on", () => {
    for (const token of [
      "--brown-700",
      "--duration-slow",
      "--ease-out",
      "--type-display",
      "--type-body-lg",
      "--color-text-primary",
      "--nav-bar-block-size",
    ]) {
      expect(read).toContain(token);
    }
  });

  test("every token it reads is defined by the system or by the section itself", () => {
    for (const token of read) {
      const defined = local.has(token) || variables.includes(`${token}:`);
      expect(defined ? token : `undefined token ${token}`).toBe(token);
    }
  });

  test("defines its local tokens on the section, where the canvas can inherit them", () => {
    expect([...local].sort()).toEqual([
      "--hero-behind",
      "--hero-bleed-block",
      "--hero-dot-ink",
      "--hero-dot-pitch",
      "--hero-dot-size",
      "--hero-ground-ink",
      "--hero-nav-block",
    ]);
    expect(rule(/\.hero/)).toMatch(/--hero-ground-ink:\s*14%/);
  });
});
