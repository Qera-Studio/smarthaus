import { compile } from "sass";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { DRIFT_RUNS } from "../brands";

/**
 * The hero stylesheet's contract, on the compiled CSS. jsdom applies no CSS
 * Modules, so the component tests cannot see any of this, and the strip's
 * behaviour is all CSS. Three of these rules were bugs before they were
 * tests (2026-10-28):
 *
 * - focus pausing the strip sat on .strip, so the pause button's own focus
 *   held it still after "play";
 * - the reduced-motion block came before .pause, which then won and showed
 *   the button with nothing to pause;
 * - the blur inside the fading overlay would only appear once the fade
 *   ended, because an ancestor below opacity 1 cuts backdrop-filter off
 *   (the overlay went on 2026-12-13, for the tag).
 *
 * Plus the project's SCSS rules: blocks layer, logical properties, longhands,
 * no !important, no ID selectors.
 */

const compiled = compile(join(__dirname, "../HomeHero.module.scss")).css;
const css = compiled.slice(compiled.indexOf("@layer blocks {"));

/** The declarations of the first rule whose selector matches, exactly. */
function rule(selector: string, within = css) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = within.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

/** The body of the first @media block whose query contains `query`. */
function media(query: string) {
  const start = css.indexOf(`@media ${query}`);
  if (start === -1) throw new Error(`no @media ${query}`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") depth -= 1;
    if (depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`unclosed @media ${query}`);
}

/** .proof's own rule: rule() would stop at .copy .proof, which comes first. */
const proofRule = () => css.match(/\n\s+\.proof\s*\{([^}]*)\}/)?.[1] ?? "";

describe("HomeHero.module.scss", () => {
  test("everything is in the blocks layer", () => {
    expect(css.trimStart().startsWith("@layer blocks")).toBe(true);
    expect(css.match(/@layer\s+\w+/g)).toEqual(["@layer blocks"]);
  });

  describe("the strip's motion", () => {
    test("runs only for a visitor who has not asked for less motion", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      expect(motion).toMatch(/animation-name:\s*hero-strip/);
      // Nowhere else: the reset's 0.01ms trick would run it once and stop it
      // a frame later at a random offset. Once more for the opening's list.
      expect(css.match(/animation-name:\s*hero-strip/g)).toHaveLength(2);
      expect(motion.match(/animation-name:\s*hero-strip/g)).toHaveLength(2);
    });

    test("loops forever at a steady, slow pace, as longhands", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      const track = rule(".track", motion);
      expect(track).toMatch(/animation-duration:\s*var\(--hero-strip-duration\)/);
      expect(track).toMatch(/animation-timing-function:\s*linear/);
      expect(track).toMatch(/animation-iteration-count:\s*infinite/);
      expect(track).not.toMatch(/\banimation:/);
      // 8s a card, eight cards: 2s a card faster than the 10s it was.
      expect(rule(".hero")).toMatch(/--hero-strip-duration:\s*64s/);
    });

    test("moves exactly half the track, the width of one copy, right to left", () => {
      expect(css).toMatch(/@keyframes hero-strip\s*\{\s*to\s*\{\s*translate:\s*-50% 0;?\s*\}/);
    });

    test("ends each copy in the gap, so the half is exact and the loop has no seam", () => {
      const list = rule(".list");
      const gap = list.match(/(?:^|;)\s*gap:\s*([^;]+);/)?.[1];
      const end = list.match(/padding-inline-end:\s*([^;]+);/)?.[1];
      expect(gap).toBeDefined();
      expect(end).toBe(gap);
    });

    test("stops on focus inside the track and on the pause button", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      // The second value is the opening's: see "holds neither" below.
      const paused = motion.match(
        /([^{}]+)\{\s*animation-play-state:\s*paused, running;?\s*\}/,
      )?.[1];
      const selectors = paused?.split(",").map((s) => s.trim());
      expect(selectors).toEqual([".track:focus-within", ".strip[data-paused] .track"]);
    });

    // Shivanshu, 2026-12-13: hover slows it, through the animation's own rate
    // (StripControls), and the stylesheet has no stop for it.
    test("does not stop on hover", () => {
      expect(css).not.toMatch(/\.track:hover/);
    });

    test("no hold on the drift stops the opening's own run, which comes second", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      expect(rule(".strip[data-dragging] .track", motion)).toMatch(
        /animation-play-state:\s*paused, running/,
      );
      expect(rule(":where(:root[data-intro]) .track", motion)).toMatch(
        /animation-name:\s*hero-strip, hero-arrive/,
      );
    });

    test("holds still under a dragging hand", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      expect(rule(".strip[data-dragging] .track", motion)).toMatch(
        /animation-play-state:\s*paused/,
      );
      expect(css).not.toMatch(/data-nudging/);
    });

    test("does not stop on focus anywhere in the strip, or a control would hold it", () => {
      expect(css).not.toMatch(/\.strip:focus-within/);
      expect(css).not.toMatch(/\.strip:hover/);
    });
  });

  describe("under reduced motion", () => {
    const reduce = () => media("(prefers-reduced-motion: reduce)");

    test("does not snap under a dragging hand, or the drag could not move it", () => {
      expect(rule(".strip[data-dragging]", reduce())).toMatch(/scroll-snap-type:\s*none/);
    });

    test("the strip scrolls sideways by hand, snapping to cards", () => {
      expect(rule(".strip", reduce())).toMatch(/overflow-x:\s*auto/);
      expect(rule(".strip", reduce())).toMatch(/scroll-snap-type:\s*x proximity/);
      expect(rule(".card", reduce())).toMatch(/scroll-snap-align:\s*start/);
    });

    test("drops the loops' second copies and the pause button", () => {
      expect(reduce()).toMatch(
        /\.list\[data-copy\],\s*\.brandList\[data-copy\],\s*\.control\[data-pause\]\s*\{\s*display:\s*none/,
      );
      expect(reduce()).not.toMatch(/\.control\s*\{/);
    });

    test("comes after .card and .control, so it wins at equal specificity", () => {
      const at = css.indexOf("@media (prefers-reduced-motion: reduce)");
      const after = at + reduce().length;
      expect(css.lastIndexOf(".control {", at)).toBeGreaterThan(-1);
      expect(css.lastIndexOf(".card {", at)).toBeGreaterThan(-1);
      expect(css.indexOf(".control {", after)).toBe(-1);
      expect(css.indexOf(".card {", after)).toBe(-1);
    });
  });

  // Shivanshu, 2026-12-13: in place of the overlay, the link's words in a
  // tag of glass. Since 2026-12-21 a mouse has the strip's one label instead,
  // and a card's tag is for keyboard focus and a touch screen.
  describe("the card's tag", () => {
    /** Every plain .tag rule's declarations: the glass mixin's, then its own. */
    const tag = () =>
      (css.match(/(?:^|[}\s])\.tag\s*\{[^}]*\}/gm) ?? [])
        .filter((body) => !body.includes("background-color: rgb(var(--glass-tint)"))
        .join("\n");

    test("the link covers the card, over the photograph", () => {
      const link = rule(".link");
      expect(link).toMatch(/position:\s*absolute/);
      expect(link).toMatch(/inset:\s*0/);
      expect(link).toMatch(/z-index:\s*1/);
    });

    test("the photograph has no shade, blur or overlay over it any more", () => {
      expect(css).not.toMatch(/\.overlay|--hero-card-shade|--hero-card-blur|\.card::before/);
    });

    test("is hidden until keyboard focus, or a hover where there is no label", () => {
      expect(tag()).toMatch(/opacity:\s*0/);
      expect(css).toMatch(
        /:where\(\.strip:not\(\[data-hand\]\)\) \.card:hover \.tag,\s*\.link:focus-visible \.tag\s*\{\s*opacity:\s*1/,
      );
    });

    test("never shows under a mouse that has the label, which would say it twice", () => {
      expect(css).not.toMatch(/(^|[,}]\s*)\.card:hover/m);
      expect(css).not.toMatch(/\[data-hover\]/);
    });

    test("always shows where there is no hover to bring it, still, at the foot", () => {
      expect(rule(".tag", media("(hover: none)"))).toMatch(/opacity:\s*1/);
      expect(tag()).toMatch(/inset-block-end:\s*16px/);
      expect(tag()).toMatch(/inset-inline-start:\s*16px/);
    });

    test("under keyboard focus sits in the middle, in either direction", () => {
      const focused = css.match(/\.link:focus-visible \.tag\s*\{([^}]*)\}/g)?.at(-1) ?? "";
      expect(focused).toMatch(/inset-block:\s*0/);
      expect(focused).toMatch(/inset-inline:\s*0/);
      expect(focused).toMatch(/margin:\s*auto/);
      expect(focused).toMatch(/inline-size:\s*fit-content/);
      expect(focused).toMatch(/block-size:\s*fit-content/);
    });

    test("never takes the pointer, which goes to the link under it", () => {
      expect(tag()).toMatch(/pointer-events:\s*none/);
    });

    test("is the site's glass, square, as its buttons are", () => {
      expect(tag()).toMatch(/border-radius:\s*0/);
      expect(tag()).toMatch(/color:\s*var\(--glass-text\)/);
      expect(css).toMatch(/\.tag::before\s*\{[^}]*background-image:\s*var\(--glass-noise\)/);
    });

    // The ink is the glass's own, brown-900. Over a black photograph the tint
    // alone lifts the ground, so the tint is the light glass, which
    // contrast.test.ts holds to 4.5:1 there as browsers blend (in sRGB).
    test("is the light glass, so its words pass 4.5:1 over a black photograph", () => {
      expect(css).toMatch(/\.tag\s*\{\s*background-color:\s*var\(--glass-light\)/);
      expect(css).not.toMatch(/\.tag\s*\{\s*background-color:\s*rgb\(var\(--glass-tint\)/);
    });

    test("blurs less than the site's glass, to stay light on the photograph", () => {
      expect(css).toMatch(/\.tag\s*\{[^}]*--glass-blur:\s*6px/);
    });

    test("fades on the duration and easing tokens, as longhands", () => {
      expect(tag()).toMatch(/transition-property:\s*opacity/);
      expect(tag()).toMatch(/transition-duration:\s*var\(--duration-fast\)/);
      expect(tag()).toMatch(/transition-timing-function:\s*var\(--ease-out\)/);
      expect(tag()).not.toMatch(/\btransition:/);
    });

    test("the link's focus ring is drawn inside the card, which clips", () => {
      expect(css).toMatch(
        /\.link:focus-visible\s*\{\s*outline:\s*2px solid var\(--color-text-inverse\);\s*outline-offset:\s*-4px/,
      );
      expect(rule(".card")).toMatch(/overflow:\s*hidden/);
    });
  });

  // Shivanshu, 2026-12-21: one label for the whole strip, which follows the
  // pointer everywhere over it and never closes between two cards.
  describe("the strip's one label", () => {
    /** The roll: the one motion block that has the label's keyframes in it. */
    const rolls = () => {
      const start = css.lastIndexOf(
        "@media (prefers-reduced-motion: no-preference)",
        css.indexOf("animation-name: hero-label"),
      );
      return css.slice(start, css.indexOf("@keyframes hero-label"));
    };

    test("is the tag's glass and type, so the tag is its measure", () => {
      // One rule draws both: a tag of another size would give the label a
      // width its words do not fill.
      expect(css).toMatch(/\.label,\s*\.tag\s*\{[^}]*font-size:\s*var\(--font-size-sm\)/);
      expect(css).toMatch(/\.label,\s*\.tag\s*\{[^}]*padding-inline:\s*12px/);
      expect(css).toMatch(/\.label,\s*\.tag\s*\{\s*background-color:\s*var\(--glass-light\)/);
      const alone = [...css.matchAll(/([^,\s])\s*\.(?:label|tag)\s*\{([^}]*)\}/g)].map(
        (m) => m[2]!,
      );
      expect(alone.length).toBeGreaterThanOrEqual(2);
      for (const own of alone) expect(own).not.toMatch(/font-size|padding/);
    });

    test("is on the screen, not in the strip, which clips what runs past it", () => {
      expect(rule(".strip")).toMatch(/overflow:\s*hidden/);
      expect(rule(".label")).toMatch(/position:\s*fixed/);
    });

    // Shivanshu, 2026-12-21: "View" never moves, so the box is pinned by the
    // side its words start at, right in Arabic, and nothing centres it.
    test("grows and shrinks at its end alone", () => {
      const own = rule(".label");
      expect(own).toMatch(/inset-inline-start:\s*0/);
      expect(own).toMatch(/display:\s*flex/);
      expect(own).not.toMatch(/transform|center|direction/);
      // What it has not grown to yet is cut, not spilled past the glass.
      expect(own).toMatch(/overflow:\s*clip/);
    });

    test("gives the words that stay no motion of their own, and the space after them", () => {
      expect(rule(".label")).toMatch(/white-space:\s*pre;/);
      expect(css).not.toMatch(/\.label > :first-child|\.label > span\s*\{/);
      // Every animated part is a slot: a span inside a span.
      const moved = [...rolls().matchAll(/(\.label[^{}]*?)\s*\{/g)].map((m) => m[1]);
      expect(moved).toEqual([".label span span:not([data-now])", ".label [data-now]"]);
    });

    test("shows only where a mouse can hover, and hides the pointer only while it shows", () => {
      const hover = media("(hover: hover)");
      expect(rule(".label[data-on]", hover)).toMatch(/opacity:\s*1/);
      expect(rule(".label[data-on] + .strip", hover)).toMatch(/cursor:\s*none/);
      expect(css.match(/cursor:\s*none/g)).toHaveLength(1);
      // Nowhere else: a touch screen has each card's own tag.
      expect(css.match(/\.label\[data-on\]\s*\{/g)).toHaveLength(1);
    });

    test("keeps both names in one place, one in and one out", () => {
      const slot = rule(".label span span");
      expect(slot).toMatch(/grid-row:\s*1/);
      expect(slot).toMatch(/grid-column:\s*1/);
      expect(rule(".label span span:not([data-now])")).toMatch(/opacity:\s*0/);
    });

    test("rolls the old name up and out, and the new one in from under it", () => {
      const out = rule(".label span span:not([data-now])", rolls());
      expect(out).toMatch(/translate:\s*0 -100%/);
      expect(out).toMatch(/transition-property:\s*opacity, translate/);
      expect(css).toMatch(
        /@keyframes hero-label\s*\{\s*from\s*\{\s*opacity:\s*0;\s*translate:\s*0 100%/,
      );
      // Only the words that leave transition: on the ones that come in, a
      // transition would outrank the keyframes and bring them down from above.
      expect(rule(".label [data-now]", rolls())).not.toMatch(/transition/);
    });

    // The reset only shortens an animation to a hundredth of a millisecond,
    // which still draws its first frame: the new name out of sight and out of
    // place, for one frame of every change (found 2026-12-21).
    test("has nothing to roll under reduced motion, not even for a frame", () => {
      const still = css.replace(rolls(), "");
      for (const [, body] of still.matchAll(/\.label[^{},]*\{([^}]*)\}/g)) {
        expect(body).not.toMatch(/animation|translate|transition-property:[^;]*translate/);
      }
    });

    test("rolls both on one clock, so neither waits for the other", () => {
      const time = /duration:\s*(var\([^)]*\))/;
      const leaves = rule(".label span span:not([data-now])", rolls()).match(time)?.[1];
      expect(leaves).toBe("var(--duration-normal)");
      expect(rule(".label [data-now]", rolls()).match(time)?.[1]).toBe(leaves);
    });
  });

  describe("layout", () => {
    test("the strip leaves body's guttered column and runs edge to edge", () => {
      const strip = rule(".strip");
      expect(strip).toMatch(/inline-size:\s*100vw/);
      expect(strip).toMatch(/margin-inline:\s*calc\(50% - 50vw\)/);
      expect(strip).toMatch(/overflow:\s*hidden/);
    });

    test("the glass fills the screen to the strip's top edge, at 95% of it", () => {
      // 2026-11-14: the strip shows only its top above the fold, so the page
      // asks to be scrolled; first at 90%, then 95% the same day.
      const hero = rule(".hero");
      expect(hero).toMatch(/--hero-peek:\s*5svh/);
      expect(hero).toMatch(
        /min-block-size:\s*calc\(100svh - var\(--hero-above\) - var\(--hero-below\) - var\(--hero-peek\) \+ var\(--hero-strip-block\)\)/,
      );
      // A minimum, so copy that needs more room pushes the strip down rather
      // than running under it. The old fixed height and its floor are gone.
      expect(hero).not.toMatch(/(^|[;\s])block-size:/);
      expect(css).not.toMatch(/--hero-min-block/);
      expect(hero).not.toMatch(/padding-block-end/);
    });

    test("on a short phone the copy sits tighter", () => {
      const short = media("(max-width: 1023px) and (max-height: 45rem)");
      expect(short).toMatch(/(^|[;{\s])gap:\s*8px/);
      expect(short).toMatch(/padding-block-start:\s*8px/);
    });

    test("below lg it ends above the floating nav; from lg the nav is above", () => {
      expect(rule(".hero")).toMatch(/--hero-above:\s*var\(--announce-block-size\)/);
      expect(rule(".hero")).toMatch(/--hero-below:\s*calc\(\s*var\(--nav-bar-block-size\)/);
      expect(css).toMatch(
        /--hero-above:\s*calc\(\s*var\(--announce-block-size\) \+ var\(--nav-rest-inset\) \+ var\(--nav-top-block-size\)\s*\)/,
      );
      expect(css).toMatch(/--hero-below:\s*0px/);
    });

    test("the strip keeps its own height, a share of the screen, on the dark ground", () => {
      // It no longer gives way to the copy: the hero grows instead (above).
      const strip = rule(".strip");
      expect(rule(".hero")).toMatch(/--hero-strip-block:\s*42svh/);
      expect(strip).toMatch(/flex:\s*none/);
      expect(strip).toMatch(/block-size:\s*var\(--hero-strip-block\)/);
      expect(strip).toMatch(/background-color:\s*var\(--brown-950\)/);
      expect(rule(".controls")).toMatch(/flex:\s*none/);
    });

    test("the copy is centred, as the design sets it", () => {
      // 2026-11-14 (Figma 4886:1856): centred on the glass, where until then
      // everything read from the start edge.
      const copy = rule(".copy");
      expect(copy).toMatch(/align-items:\s*center/);
      expect(copy).toMatch(/text-align:\s*center/);
      expect(proofRule()).toMatch(/justify-content:\s*center/);
      expect(rule(".copy")).not.toMatch(/padding-inline/);
    });

    test("the proofs sit under the email field at every width, never in a corner", () => {
      expect(rule(".copy")).toMatch(/flex-direction:\s*column/);
      expect(css).not.toMatch(/grid-area/);
      expect(css).not.toMatch(/justify-self:\s*end/);
      expect(proofRule()).toMatch(/margin-block-start:\s*24px/);
    });

    test("one line with drawn rules wherever it fits, wrapping with none on a phone", () => {
      expect(proofRule()).toMatch(/flex-wrap:\s*wrap/);
      expect(css).toMatch(/\.proof\s*\{\s*flex-wrap:\s*nowrap/);
      const drawn = rule(".proof li + li::before");
      expect(drawn).toMatch(/inline-size:\s*1px/);
      expect(drawn).toMatch(/background-color:\s*currentcolor/);
      expect(drawn).toMatch(/content:\s*""/);
    });

    test("the copy is centred in what is left, so the strip stays at the bottom", () => {
      const copy = rule(".copy");
      expect(copy).toMatch(/margin-block:\s*auto/);
      expect(copy).toMatch(/flex:\s*none/);
      // The strip is the hero's last box and the hero ends at the screen's foot.
      expect(rule(".hero")).not.toMatch(/padding-block-end/);
    });

    test("the strip leaves vertical scroll to the page and sideways to the drag", () => {
      const strip = rule(".strip");
      expect(strip).toMatch(/touch-action:\s*pan-y pinch-zoom/);
      expect(strip).toMatch(/user-select:\s*none/);
    });

    test("cards are as tall as the strip, at 4:3, and never wider than 80% of it", () => {
      for (const selector of [".track", ".list", ".card"]) {
        expect(rule(selector)).toMatch(/block-size:\s*100%/);
      }
      // In the strip's height, not aspect-ratio, which left a gap in WebKit;
      // at most 80% of its width, so a phone shows the next card beside it
      // (Shivanshu, 2026-12-13).
      expect(rule(".card")).toMatch(/inline-size:\s*min\(133\.3333333333cqb, 80cqi\)/);
      expect(rule(".strip")).toMatch(/container-type:\s*size/);
    });

    test("images fill their card without distortion", () => {
      expect(rule(".image")).toMatch(/object-fit:\s*cover/);
    });

    test("the controls sit at the end of the column, above the strip", () => {
      const controls = rule(".controls");
      expect(controls).toMatch(/justify-content:\s*flex-end/);
      expect(controls).toMatch(/align-self:\s*stretch/);
    });

    test("the pause button is glass, at 32px", () => {
      const control = rule(".control");
      expect(control).toMatch(/inline-size:\s*32px/);
      expect(control).toMatch(/block-size:\s*32px/);
      expect(control).toMatch(/background-color:\s*var\(--glass-bg/);
      expect(css).toMatch(/\.control svg\s*\{\s*opacity:\s*0\.45/);
      expect(css).toMatch(
        /\.control:hover svg,\s*\.control\[aria-pressed=true\] svg\s*\{\s*opacity:\s*1/,
      );
    });

    test("its tap area stays 44px around the smaller face", () => {
      expect(rule(".control::after")).toMatch(
        /inset:\s*calc\(\(32px - var\(--size-touch-target\)\) \/ 2\)/,
      );
    });

    test("the proofs are small, in the light ink at full strength, no weight, no outline", () => {
      // Full strength on the dark ground: the glass can be as bright as its
      // cap (glass-shader.ts), where 70% would fall under 4.5:1.
      const proof = proofRule();
      expect(proof).toMatch(/font-size:\s*var\(--font-size-sm\)/);
      expect(proof).toMatch(/(^|[;\s])gap:\s*4px 12px/);
      expect(proof).toMatch(/color:\s*var\(--color-text-inverse\)/);
      expect(proof).not.toMatch(/opacity|font-weight|border/);
      expect(proof).toMatch(/list-style:\s*none/);
      expect(css).not.toMatch(/\.pair|\.divider/);
    });

    test("the star is in the text's colour, whatever its file holds", () => {
      const star = rule(".star");
      expect(star).toMatch(/inline-size:\s*1em/);
      expect(star).toMatch(/background-color:\s*currentcolor/);
      expect(star).toMatch(/mask-image:\s*url\("\/hero\/starIcon\.svg"\)/);
      expect(existsSync(join(process.cwd(), "public/hero/starIcon.svg"))).toBe(true);
      expect(css).not.toMatch(/siraLogo|projectsLogo|mapletechIcon/);
    });

    test("the star survives forced colours, which would paint its ground away", () => {
      expect(media("(forced-colors: active)")).toMatch(/background-color:\s*CanvasText/);
    });

    test("the subtitle runs to two lines on a desktop, and the field stands off it", () => {
      expect(rule(".lede")).toMatch(/max-inline-size:\s*56rem/);
      expect(rule(".lede")).toMatch(/font-size:\s*var\(--hero-lede-size\)/);
      expect(rule(".leadForm")).toMatch(/margin-block-start:\s*clamp\(40px, 6\.5vh, 64px\)/);
    });

    test("sets the title and the subtitle at the sizes Shivanshu settled on", () => {
      // The design's frame, then 4px and 2px under it (2026-11-14).
      const hero = rule(".hero");
      expect(hero).toMatch(/--hero-title-size:\s*clamp\(2\.5rem, calc\(6\.6vw - 4px\), 6\.25rem\)/);
      expect(hero).toMatch(
        /--hero-lede-size:\s*clamp\(1\.125rem, calc\(1\.7vw - 2px\), 1\.375rem\)/,
      );
      expect(rule(".title")).toMatch(/font-size:\s*var\(--hero-title-size\)/);
    });

    test("sets the title tighter than the headings, at -0.04em (Shivanshu, 2026-12-15)", () => {
      expect(rule(".title")).toMatch(/letter-spacing:\s*-0\.04em/);
    });

    test("sets the copy in the light ink, on the dark ground", () => {
      for (const selector of [".title", ".lede"]) {
        expect(rule(selector)).toMatch(/color:\s*var\(--color-text-inverse\)/);
      }
    });

    test("lists draw no bullets", () => {
      expect(rule(".list")).toMatch(/list-style:\s*none/);
    });
  });

  describe("project rules", () => {
    test("logical properties only", () => {
      expect(css).not.toMatch(
        /(?:^|[\s;{])(?:padding|margin|border)-(?:left|right|top|bottom)\s*:/m,
      );
      expect(css).not.toMatch(/(?:^|[\s;{])(?:width|height|left|right|top|bottom)\s*:/m);
    });

    test("no var() inside a shorthand", () => {
      for (const prop of ["font", "background", "border", "transition", "animation"]) {
        expect(css).not.toMatch(new RegExp(`(?:^|[\\s;{])${prop}:[^;]*var\\(`, "m"));
      }
    });

    test("no !important and no ID selectors", () => {
      expect(css).not.toMatch(/!important/);
      expect(css).not.toMatch(/(?:^|[\s,}])#[a-z]/im);
    });
  });

  describe("the opening", () => {
    // Selector lists on one line, so a list can be matched whole.
    const motion = () => media("(prefers-reduced-motion: no-preference)").replace(/,\s+/g, ", ");
    const gate = ":where(:root[data-intro])";
    const held = ":where(:root[data-intro]:is([data-splash=show], [data-splash=parsing]))";

    test("plays only for a visitor who has not asked for less motion", () => {
      expect(css.match(/animation-name:\s*hero-in\b/g)).toHaveLength(1);
      expect(css.match(/animation-name:\s*hero-word/g)).toHaveLength(1);
      expect(motion()).toMatch(/animation-name:\s*hero-in\b/);
      expect(motion()).toMatch(/animation-name:\s*hero-strip, hero-arrive/);
    });

    // The email field took the CTAs' place, and the makers' marks join the
    // last step (2026-11-14).
    const fades = `${gate} .leadForm, ${gate} .leadDone, ${gate} .proof, ${gate} .brands, ${gate} .controls`;
    const ms = (name: string) =>
      Number(rule(gate, motion()).match(new RegExp(`--${name}:\\s*(\\d+)ms`))?.[1]);

    test("plays only while <html> carries data-intro", () => {
      expect(rule(fades, motion())).toMatch(/animation-name:\s*hero-in/);
      expect(rule(`${gate} .word`, motion())).toMatch(/animation-name:\s*hero-word/);
      expect(rule(`${gate} .track`, motion())).toMatch(/animation-name:\s*hero-strip, hero-arrive/);
    });

    // Let go at its own end, a piece could draw its first frame again as its
    // last in WebKit (2 in 12 loads, 2026-12-21). The hold ends with data-intro.
    test("holds each piece at its end, and only under the gate, so nothing is held for good", () => {
      expect(css).not.toMatch(/animation-fill-mode:\s*(forwards|backwards)/);
      expect(rule(fades, motion())).toMatch(/animation-fill-mode:\s*both/);
      expect(rule(`${gate} .word`, motion())).toMatch(/animation-fill-mode:\s*both/);
      expect(rule(`${gate} .track`, motion())).toMatch(/animation-fill-mode:\s*none, both/);
      // The third is the scroll-driven parallax, which holds its place at
      // either end of the scroll by design.
      expect(css.match(/animation-fill-mode:\s*both/g)).toHaveLength(3);
    });

    test("its timings sit on <html>, so the nav and the bar share them", () => {
      expect(ms("intro-duration")).toBe(2133);
      expect(rule(gate, motion())).toMatch(/--intro-shift:\s*24px/);
      expect(rule(fades, motion())).toMatch(/animation-duration:\s*var\(--intro-duration\)/);
    });

    test("in order: title, subtitle, then the CTAs with the strip, then the two lines", () => {
      expect(rule(`${gate} .leadForm, ${gate} .leadDone`, motion())).toMatch(
        /animation-delay:\s*var\(--intro-together\)/,
      );
      expect(rule(`${gate} .track`, motion())).toMatch(
        /animation-delay:\s*0s, var\(--intro-together\)/,
      );
      // The list that opens right after a closing brace, not the tail of the
      // longer list that sets the keyframes.
      expect(
        rule(
          `}\n${gate} .proof, ${gate} .brands, ${gate} .controls`,
          motion().replace(/\}\s+/g, "}\n"),
        ),
      ).toMatch(/animation-delay:\s*var\(--intro-rest\)/);
      expect(ms("intro-lede-start")).toBeLessThan(ms("intro-together"));
      expect(ms("intro-together")).toBeLessThan(ms("intro-rest"));
    });

    test("no part of it runs past five seconds, or it would need a pause (WCAG 2.2.2)", () => {
      const arrive = Number(rule(".hero").match(/--hero-arrive-duration:\s*(\d+)ms/)?.[1]);
      const lastLedeWord = ms("intro-lede-start") + 23 * ms("intro-lede-stagger");
      for (const end of [
        ms("intro-together") + arrive,
        ms("intro-rest") + ms("intro-duration"),
        ms("intro-together") + ms("intro-duration"),
        lastLedeWord + ms("intro-word-duration"),
      ]) {
        expect(end).toBeLessThan(5000);
      }
    });

    test("is 1.5x the speed of the last cut, to the millisecond", () => {
      const last: Record<string, number> = {
        "intro-duration": 3200,
        "intro-word-duration": 1600,
        "intro-title-stagger": 300,
        "intro-lede-start": 800,
        "intro-lede-stagger": 90,
        "intro-together": 1200,
        "intro-rest": 1700,
      };
      for (const [name, was] of Object.entries(last)) {
        expect(ms(name)).toBe(Math.round(was / 1.5));
      }
    });

    test("the opening's last step is the pause row, which StripControls waits for", () => {
      const end = (delay: string, duration: number) => ms(delay) + duration;
      const arrive = Number(rule(".hero").match(/--hero-arrive-duration:\s*(\d+)ms/)?.[1]);
      const row = end("intro-rest", ms("intro-duration"));
      expect(row).toBeGreaterThan(end("intro-together", arrive));
      expect(row).toBeGreaterThan(end("intro-together", ms("intro-duration")));
      expect(row).toBeGreaterThan(
        ms("intro-lede-start") + 17 * ms("intro-lede-stagger") + ms("intro-word-duration"),
      );
    });

    describe("word by word", () => {
      test("each word only fades: nothing that would make it inline-block", () => {
        expect(css).toMatch(/@keyframes hero-word\s*\{\s*from\s*\{\s*opacity:\s*0;?\s*\}\s*\}/);
        expect(css).not.toMatch(/\.word\s*\{[^}]*display/);
      });

      // Every word's place, as the browser would count it: its ones, and the
      // last tens rule that reaches it.
      test("gives every word a place of its own, in order, from none", () => {
        const ones = [
          ...motion().matchAll(/\.word:nth-of-type\(10n ?\+ ?(\d+)\)\s*\{\s*--ones: (\d+)/g),
        ];
        const tens = [
          ...motion().matchAll(/\.word:nth-of-type\(n ?\+ ?(\d+)\)\s*\{\s*--tens: (\d+)/g),
        ];
        const place = (n: number) =>
          Number(tens.filter(([, from]) => n >= Number(from)).at(-1)?.[2] ?? 0) * 10 +
          Number(ones.find(([, at]) => n % 10 === Number(at))?.[2] ?? 0) -
          1;
        for (let n = 1; n <= 24; n += 1) expect(place(n)).toBe(n - 1);
        // Zero on the word itself, so one never takes a count from further up.
        expect(rule(`${gate} .word`, motion())).toMatch(
          /--ones: 0;\s*--tens: 0;\s*--place: calc\(var\(--tens\) \* 10 \+ var\(--ones\) - 1\)/,
        );
      });

      test("the title's words follow one another by the stagger", () => {
        expect(rule(`${gate} .title .word`, motion())).toMatch(
          /animation-delay:\s*calc\(var\(--place\) \* var\(--intro-title-stagger\)\)/,
        );
      });

      test("the lede's follow on from its own start", () => {
        expect(rule(`${gate} .lede .word`, motion())).toMatch(
          /animation-delay:\s*calc\(var\(--intro-lede-start\) \+ var\(--place\) \* var\(--intro-lede-stagger\)\)/,
        );
      });

      test("sets no inline style a strict CSP would report: the delay is in the sheet", () => {
        const source = readFileSync(join(__dirname, "../HomeHero.tsx"), "utf8");
        expect(source).not.toMatch(/style=\{/);
      });
    });

    test("the rail starts very fast past the screen's edge, then brakes hard", () => {
      expect(css).toMatch(
        /@keyframes hero-arrive\s*\{\s*from\s*\{\s*translate:\s*calc\(100vw \+ 12\.5%\) 0;?\s*\}/,
      );
      const [x1, y1, x2, y2] = rule(".hero")
        .match(/--hero-arrive-ease:\s*cubic-bezier\(([^)]*)\)/)![1]!
        .split(",")
        .map(Number);
      // Over five times its mean speed as it sets off, with no overshoot.
      expect(y1! / x1!).toBeGreaterThan(5);
      expect(y2).toBe(1);
      expect(x2).toBeGreaterThan(0);
      expect(rule(`${gate} .track`, motion())).toMatch(
        /animation-timing-function:\s*linear, var\(--hero-arrive-ease\)/,
      );
    });

    test("is added to the drift, so the drift keeps its clock under it", () => {
      expect(rule(`${gate} .track`, motion())).toMatch(/animation-composition:\s*replace, add/);
    });

    // A fling's glide is an animation of its own over the drift
    // (StripControls), which hover and the pause button do not hold, so the
    // stylesheet has nothing to run through them.
    test("no rule runs the drift through hover for a glide", () => {
      expect(motion()).not.toContain("data-gliding");
    });

    test("a drag holds the drift after hover and pause do", () => {
      const m = motion();
      expect(m.indexOf(".strip[data-dragging] .track")).toBeGreaterThan(
        m.indexOf(".strip[data-paused] .track"),
      );
    });

    test("the track, not the strip, so the cards run off the strip's own edge", () => {
      expect(() => rule(`${gate} .strip`, motion())).toThrow();
    });

    test("the lead cards hang off the track's start, out of its width", () => {
      const lead = rule(".lead");
      expect(lead).toMatch(/position:\s*absolute/);
      expect(lead).toMatch(/inset-inline-end:\s*100%/);
      expect(rule(".track")).toMatch(/position:\s*relative/);
    });

    test("the copy rises in from below as it fades", () => {
      expect(css).toMatch(
        /@keyframes hero-in\s*\{\s*from\s*\{\s*opacity:\s*0;\s*translate:\s*0 var\(--intro-shift\);?\s*\}/,
      );
    });

    test("waits while the splash covers the page, or a seen tab's HTML is still coming in", () => {
      const waiting = rule(
        `${held} .word, ${held} .leadForm, ${held} .leadDone, ${held} .proof, ${held} .brands, ${held} .controls, ${held} .track`,
        motion(),
      );
      expect(waiting).toMatch(/animation-play-state:\s*paused/);
    });

    test("its gate adds no specificity, under the 0,3,0 cap", () => {
      expect(css).not.toMatch(/(?<!:where\():root\[/);
    });
  });

  describe("the cards from lg", () => {
    test("the strip's height is a 30vw card at 4:3, 20% under the last size", () => {
      expect(media("(min-width: 1024px)")).toMatch(/--hero-strip-block:\s*min\(22\.5vw, 36svh\)/);
      expect((30 * 3) / 4).toBe(22.5);
      expect(22.5).toBeCloseTo(28.125 * 0.8);
    });

    test("keeps its size below lg", () => {
      expect(rule(".hero")).toMatch(/--hero-strip-block:\s*42svh/);
    });
  });

  describe("the page's scroll", () => {
    // The @supports block, which sits in a motion block of its own.
    const timeline = () => {
      const start = css.indexOf("@supports (animation-timeline: scroll())");
      if (start === -1) throw new Error("no @supports block");
      const before = css.lastIndexOf("@media", start);
      expect(css.slice(before, start)).toMatch(/^@media \(prefers-reduced-motion: no-preference\)/);
      return css.slice(start);
    };

    test("comes after .image, so the photograph's parallax height wins", () => {
      const base = css.search(/(?:^|[}\s])\.image\s*\{[^}]*object-fit/m);
      expect(base).toBeGreaterThan(-1);
      expect(css.indexOf("@supports (animation-timeline: scroll())")).toBeGreaterThan(base);
    });

    test("the photographs slide through their cards over the hero's height", () => {
      const image = rule(".image", timeline());
      expect(image).toMatch(/block-size:\s*calc\(100% \+ 25%\)/);
      expect(image).toMatch(/animation-name:\s*hero-parallax/);
      expect(image).toMatch(/animation-timeline:\s*scroll\(root\)/);
      expect(image).toMatch(/animation-range:\s*0 var\(--hero-parallax-range\)/);
      // From the spare showing at the foot to none: 25 of 125.
      const from = css.match(
        /@keyframes hero-parallax\s*\{\s*from\s*\{\s*translate:\s*0 (-[\d.]+)%/,
      )?.[1];
      expect(Number(from)).toBeCloseTo(-20, 2);
    });

    test("only for a visitor who allows motion, on a browser with scroll timelines", () => {
      expect(css.match(/animation-name:\s*hero-parallax/g)).toHaveLength(1);
      expect(timeline()).toMatch(/animation-name:\s*hero-parallax/);
      // The strip itself never runs on the page's scroll (2026-12-21).
      expect(css).not.toMatch(/hero-scroll/);
      // Without them the photograph is its card's own size.
      expect(rule(".image")).toMatch(/block-size:\s*100%/);
    });
  });

  describe("the glass's ground, drawn by the stylesheet first", () => {
    const ground = () => rule(".hero::before");

    test("is the small ground picture under a drawn line at each reed's edge", () => {
      const g = ground();
      expect(g).toMatch(/background-color:\s*var\(--brown-950\)/);
      expect(g).toMatch(/url\("\/hero\/glass\/ground\.webp"\)/);
      expect(g).toMatch(/background-size:\s*var\(--hero-reed\) 100%, cover/);
      expect(g).toMatch(/background-repeat:\s*repeat-x, no-repeat/);
      expect(existsSync(join(process.cwd(), "public/hero/glass/ground.webp"))).toBe(true);
    });

    test("puts a reed edge on the centre line, as the canvas does", () => {
      expect(ground()).toMatch(
        /background-position:\s*calc\(50% \+ var\(--hero-reed\) \/ 2\) 0, center/,
      );
    });

    test("sizes a reed as glass.ts does: the design's share, held between 40 and 80px", () => {
      expect(rule(".hero")).toMatch(/--hero-reed:\s*clamp\(40px, calc\(100vw \/ 24\.3\), 80px\)/);
    });

    test("never zooms the picture past 1.9 screens wide on a tall screen, as cover() does not", () => {
      const portrait = rule(".hero::before", media("(orientation: portrait)"));
      expect(portrait).toMatch(/background-size:\s*var\(--hero-reed\) 100%, 100% 100%, 190vw auto/);
      expect(portrait).toMatch(/background-position:[^;]*top/);
    });

    // Its last rows are near black (#020200) and ended in a faint straight
    // line over brown-950, under the email field on a phone (2026-12-13).
    test("fades the picture's last quarter into the ground on a tall screen, so it ends in no line", () => {
      const portrait = rule(".hero::before", media("(orientation: portrait)"));
      const layers = portrait.match(/background-image:([^;]*)/)![1]!;
      // 512 by 288 at 190vw wide ends 106.875vw down.
      expect(layers).toMatch(
        /^\s*linear-gradient\(to right.*\), linear-gradient\(transparent calc\(106\.875vw \* 0\.75\), var\(--brown-950\) 106\.875vw\), url\("\/hero\/glass\/ground\.webp"\)$/,
      );
      expect(portrait).toMatch(/background-position:\s*[^,]+, 0 0, top/);
      expect(portrait).toMatch(/background-repeat:\s*repeat-x, no-repeat, no-repeat/);
    });

    test("runs edge to edge, up under the nav, and stops at the strip's top", () => {
      const g = ground();
      expect(g).toMatch(/inset-inline:\s*calc\(50% - 50vw\)/);
      expect(g).toMatch(
        /inset-block:\s*calc\(-1 \* var\(--hero-nav-over\)\) var\(--hero-strip-block\)/,
      );
    });

    test("sits under every box of the page, and takes no pointer", () => {
      const g = ground();
      expect(g).toMatch(/z-index:\s*var\(--hero-behind\)/);
      expect(g).toMatch(/pointer-events:\s*none/);
      expect(rule(".hero")).toMatch(/--hero-behind:\s*-1/);
      expect(rule(".hero")).toMatch(/position:\s*relative/);
      // Not isolated: the negative level is the page's, under the nav.
      expect(rule(".hero")).not.toMatch(/isolation|z-index/);
    });
  });

  describe("the glass's canvas", () => {
    test("covers exactly the ground's box", () => {
      const glass = rule(".glass");
      expect(glass).toMatch(/inset-block-start:\s*calc\(-1 \* var\(--hero-nav-over\)\)/);
      expect(glass).toMatch(/inline-size:\s*100vw/);
      expect(glass).toMatch(
        /block-size:\s*calc\(100% \+ var\(--hero-nav-over\) - var\(--hero-strip-block\)\)/,
      );
      expect(glass).toMatch(/z-index:\s*var\(--hero-behind\)/);
      expect(glass).toMatch(/pointer-events:\s*none/);
    });

    test("is unseen until its first frame is drawn, then fades in", () => {
      expect(rule(".glass")).toMatch(/opacity:\s*0/);
      expect(rule(".glass")).toMatch(/transition-property:\s*opacity/);
      expect(rule(".hero[data-ready] .glass")).toMatch(/opacity:\s*1/);
    });

    test("reaches under the nav from lg only, where the nav sits on the hero", () => {
      expect(rule(".hero")).toMatch(/--hero-nav-over:\s*0px/);
      expect(media("(min-width: 1024px)")).toMatch(
        /--hero-nav-over:\s*calc\(var\(--nav-rest-inset\) \+ var\(--nav-top-block-size\)\)/,
      );
    });
  });

  describe("the email field", () => {
    test("is 44px tall and 376px wide, the button filling what the frame leaves", () => {
      const field = rule(".field");
      expect(field).toMatch(/block-size:\s*var\(--size-touch-target\)/);
      expect(field).toMatch(/inline-size:\s*min\(100%, 23\.5rem\)/);
      expect(rule(".field button")).toMatch(/block-size:\s*100%/);
    });

    test("lets the glass show through a light wash of the dark ground", () => {
      expect(rule(".field")).toMatch(
        /background-color:\s*color-mix\(in srgb, var\(--brown-950\) 40%, transparent\)/,
      );
    });

    test("shows focus by its frame going to full strength, in place of a ring", () => {
      // The ring was removed at Shivanshu's call (2026-11-14); the frame is
      // the field's focus indicator.
      expect(rule(".field")).toMatch(
        /border-color:\s*color-mix\(in srgb, var\(--color-text-inverse\) 60%, transparent\)/,
      );
      expect(rule(".field:focus-within")).toMatch(/border-color:\s*var\(--color-text-inverse\)/);
      expect(rule(".input")).toMatch(/outline-style:\s*none/);
    });

    test("sets what is typed at 16px, so a phone does not zoom into it", () => {
      expect(rule(".input")).toMatch(/font-size:\s*var\(--type-field\)/);
    });

    test("keeps an address the browser filled in its own colours, not the browser's blue", () => {
      const filled =
        css.match(/\.input:autofill,\s*\.input:-webkit-autofill\s*\{([^}]*)\}/)?.[1] ?? "";
      expect(filled).toMatch(/-webkit-text-fill-color:\s*var\(--color-text-inverse\)/);
      expect(filled).toMatch(/transition-delay:\s*99999s/);
    });

    test("reads its placeholder in the light ink, at full opacity across browsers", () => {
      const placeholder = rule(".input::placeholder");
      expect(placeholder).toMatch(/var\(--color-text-inverse\) 70%/);
      expect(placeholder).toMatch(/opacity:\s*1/);
    });

    test("underlines the link after a send, ringed on keyboard focus", () => {
      expect(rule(".leadDone a")).toMatch(/text-decoration-line:\s*underline/);
      expect(css).toMatch(
        /\.leadDone a:focus-visible\s*\{\s*outline:\s*2px solid var\(--color-text-inverse\)/,
      );
    });
  });

  describe("the makers' marks", () => {
    test("stand still in the middle, wrapping on a narrow screen (Shivanshu, 2026-12-12)", () => {
      const track = rule(".brandTrack");
      expect(track).toMatch(/justify-content:\s*center/);
      expect(track).not.toMatch(/animation|inline-size/);
      const list = rule(".brandList");
      expect(list).toMatch(/flex-wrap:\s*wrap/);
      expect(list).toMatch(/justify-content:\s*center/);
      expect(list).toMatch(/padding-inline:\s*16px/);
    });

    test("drift only while the track holds copies, by one run, and never under reduced motion", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      const drift = ".brandTrack:has([data-copy])";
      const track = rule(drift, motion);
      expect(track).toMatch(/animation-name:\s*hero-marks/);
      expect(track).toMatch(/inline-size:\s*max-content/);
      expect(css.match(/animation-name:\s*hero-marks/g)).toHaveLength(1);
      expect(track).toMatch(/animation-duration:\s*var\(--hero-brands-duration\)/);
      expect(track).toMatch(/animation-iteration-count:\s*infinite/);
      expect(rule(`${drift} .brandList`, motion)).toMatch(/flex-wrap:\s*nowrap/);
      // One run of DRIFT_RUNS: a seventh of the track.
      const by = Number(
        css.match(/@keyframes hero-marks\s*\{\s*to\s*\{\s*translate:\s*(-[\d.]+)% 0/)?.[1],
      );
      expect(by).toBeCloseTo(-100 / DRIFT_RUNS, 6);
      // 35px a second over one run of about 490px.
      expect(rule(".hero")).toMatch(/--hero-brands-duration:\s*14s/);
    });

    test("stop with the strip's pause button, the stop WCAG 2.2.2 asks for", () => {
      const motion = media("(prefers-reduced-motion: no-preference)");
      expect(motion).toMatch(
        /:where\(\.hero:has\(\.strip\[data-paused\]\)\) \.brandTrack\s*\{\s*animation-play-state:\s*paused/,
      );
    });

    test("do not stop under a pointer: they slow, in StripControls", () => {
      expect(css).not.toMatch(/\.brandTrack:hover/);
    });

    test("are one tone, light and let down, whatever colours their files carry", () => {
      const mark = rule(".brand");
      expect(mark).toMatch(/filter:\s*brightness\(0\) invert\(1\)/);
      expect(mark).toMatch(/opacity:\s*var\(--hero-brands-ink\)/);
    });

    test("show their own colours under forced colours, where white could vanish", () => {
      // Its own forced-colours block, not the star's, which media() finds first.
      expect(css).toMatch(/@media \(forced-colors: active\)\s*\{\s*\.brand\s*\{\s*filter:\s*none/);
    });

    test("sit 80px apart on a rail edge to edge, each drifting run ending in its gap", () => {
      const rail = rule(".brands");
      expect(rail).toMatch(/inline-size:\s*100vw/);
      expect(rail).toMatch(/overflow:\s*hidden/);
      expect(rule(".brandList")).toMatch(/gap:\s*80px/);
      const motion = media("(prefers-reduced-motion: no-preference)");
      expect(rule(".brandTrack:has([data-copy]) .brandList", motion)).toMatch(
        /padding-inline:\s*0 80px/,
      );
    });
  });
});

describe("the strip and the marks in Arabic", () => {
  // Two copies moved left by half: laid right to left, the second copy would
  // sit to the left of the first and the loop would open on empty track.
  test("the strip runs left to right whatever the page's direction", () => {
    expect(rule(".strip")).toMatch(/direction:\s*ltr/);
  });

  test("the makers' marks too", () => {
    expect(rule(".brands")).toMatch(/direction:\s*ltr/);
  });

  test("a card's words read in the page's direction again, by its dir attribute", () => {
    expect(rule("[dir=rtl] .card")).toMatch(/direction:\s*rtl/);
  });

  test("nothing above the strip is pinned: the copy and the field follow the page", () => {
    const pinned = [...css.matchAll(/([^{}]+)\{[^}]*direction:\s*ltr/g)].map((m) => m[1]!.trim());
    expect(pinned.sort()).toEqual([".brands", ".strip"]);
  });
});
