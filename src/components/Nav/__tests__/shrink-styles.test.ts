import { compile } from "sass";
import { join } from "node:path";

/**
 * The desktop bar's shrink into its capsule, on the compiled CSS
 * (Nav.module.scss, "The shrink, without layout"). Until 2026-12-12 the shrink
 * animated the bar's own width and margins, a layout shift on every frame:
 * Clarity measured the site's CLS at 0.39. Now the box keeps its place and the
 * shrink is drawn. jsdom applies no CSS, so the contract is held here and the
 * result in the browser by e2e/nav-cls.spec.ts and e2e/nav-shrink.spec.ts.
 */

// One line, single spaces: Sass breaks long values across lines.
const css = compile(join(__dirname, "../Nav.module.scss")).css.replace(/\s+/g, " ");

/** Every @media block with exactly this query, joined. */
function media(query: string) {
  const blocks: string[] = [];
  const open = `@media ${query} {`;
  for (let start = css.indexOf(open); start !== -1;) {
    let depth = 0;
    let end = css.indexOf("{", start);
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      if (css[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    blocks.push(css.slice(start, end + 1));
    start = css.indexOf(open, end);
  }
  if (!blocks.length) throw new Error(`no @media ${query}`);
  return blocks.join(" ");
}

/** The declarations of every rule whose selector list matches, exactly. */
function rule(selector: string, within: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/,\s*/g, ",\\s*");
  const found = [...within.matchAll(new RegExp(`(?:^|[{}\\s])${escaped}\\s*\\{([^{}]*)\\}`, "g"))];
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return found.map((match) => match[1]).join(" ");
}

const desktop = () => media("(min-width: 1024px)");
const forced = () => media("(min-width: 1024px) and (forced-colors: active)");

describe("Nav.module.scss: the desktop bar's shrink", () => {
  it("never changes the box's size or place: nothing it animates is layout", () => {
    const stuck = rule(".nav[data-stuck]", desktop());
    for (const layout of ["max-inline-size", "inline-size", "margin-inline", "margin"]) {
      expect(stuck).not.toMatch(new RegExp(`(^|;)\\s*${layout}:`));
    }
    // The one transitioned property is the number below.
    expect(rule(".nav", desktop())).toMatch(/transition-property:\s*--nav-shrink;/);
  });

  it("is one registered number, 0 at rest and 1 stuck, read by every piece", () => {
    const registered = css.match(/@property --nav-shrink \{([^}]*)\}/);
    expect(registered?.[1]).toMatch(/syntax:\s*"<number>"/);
    // Inherited, so the pieces inside read the bar's value as it moves.
    expect(registered?.[1]).toMatch(/inherits:\s*true/);
    const bar = rule(".nav", desktop());
    expect(bar).toMatch(/--nav-shrink:\s*0;/);
    expect(rule(".nav[data-stuck]", desktop())).toMatch(/--nav-shrink:\s*1;/);
    // The bar is the size container its pieces measure, and each edge of the
    // capsule sits --nav-shift inside the bar's: half the difference between
    // the box (100cqi + 18px) and the capsule, scaled by the shrink.
    expect(bar).toMatch(/container-type:\s*inline-size/);
    expect(bar).toContain(
      "--nav-shift: calc( (100cqi + 2 * (var(--nav-padding-stuck) + 1px) - min(var(--nav-stuck-size), 100cqi + 2px)) * var(--nav-shrink) / 2 );",
    );
  });

  it("moves the logo, the button and the frame's halves inward by transform", () => {
    const inward = "translate: calc(var(--nav-shift) * var(--inline-sign)) 0;";
    const back = "translate: calc(-1 * var(--nav-shift) * var(--inline-sign)) 0;";
    // The logo's wrappers only: the svg inside carries the same class, and a
    // second translate on it carried the mark twice as far.
    expect(rule(".nav > :is(.brandFull, .brandMark)", desktop())).toContain(inward);
    expect(rule(".frameStart", desktop())).toContain(inward);
    expect(rule(".ctaSlot", desktop())).toContain(back);
    expect(rule(".frameEnd", desktop())).toContain(back);
  });

  it("cuts each half at the centre line, on the other side right to left", () => {
    const frame = rule(".frame", desktop());
    expect(frame).toMatch(/position:\s*absolute/);
    expect(frame).toMatch(/inline-size:\s*calc\(50% \+ 1px \+ var\(--nav-frame-overlap\)\)/);
    expect(frame).toMatch(
      /--nav-frame-cut:\s*calc\(var\(--nav-frame-overlap\) \+ var\(--nav-shift\)\)/,
    );
    const keep = "var(--nav-frame-keep)";
    const cut = "var(--nav-frame-cut)";
    expect(rule(".frameStart, [dir=rtl] .frameEnd", desktop())).toContain(
      `clip-path: inset(${keep} ${cut} ${keep} ${keep});`,
    );
    expect(rule(".frameEnd, [dir=rtl] .frameStart", desktop())).toContain(
      `clip-path: inset(${keep} ${keep} ${keep} ${cut});`,
    );
  });

  it("draws the frame over the glass, which hid its sides from under it", () => {
    expect(rule(".frame", desktop())).toMatch(/z-index:\s*-1;/);
    expect(rule(".nav::after", desktop())).toMatch(/z-index:\s*-2;/);
    // The frame and shadow are the halves' on the stuck bar, not the box's.
    const stuck = rule(".nav[data-stuck]", desktop());
    expect(stuck).toMatch(/border-color:\s*transparent; box-shadow:\s*none;/);
    const frame = rule(".nav[data-stuck] .frame", desktop());
    expect(frame).toMatch(/border-color:\s*var\(--glass-border\)/);
    expect(frame).toMatch(/box-shadow:\s*var\(--glass-shadow\)/);
  });

  it("clips the grain to the capsule, its tile starting at the capsule's edge", () => {
    const grain = rule(".nav::before", desktop());
    expect(grain).toMatch(/clip-path:\s*inset\(0 var\(--nav-shift\)\)/);
    expect(grain).toMatch(/background-position:\s*var\(--nav-shift\) 0/);
  });

  it("lets a press outside the capsule through to the page", () => {
    expect(rule(".nav[data-stuck]", desktop())).toMatch(/pointer-events:\s*none/);
    expect(
      rule(
        ".nav[data-stuck] :is(.brandFull, .brandMark, .panel, .ctaSlot), .nav[data-stuck]::before",
        desktop(),
      ),
    ).toMatch(/pointer-events:\s*auto/);
  });

  // The glass reaches down over the menu and folds back once it closes: it
  // took presses all the way down, a 370px column under the capsule for about
  // half a second (found 2026-12-12). The grain, cut to the capsule, takes them.
  it("takes presses on the capsule by its grain, never by the glass that reaches over the menu", () => {
    const sheet = desktop();
    const glassTakesPresses = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(
      ([, selector, body]) =>
        /\.nav(\[[^\]]+\])*::after/.test(selector!) && /pointer-events:\s*auto/.test(body!),
    );
    expect(glassTakesPresses).toBe(false);
    expect(rule(".nav::before", sheet)).toMatch(/clip-path:\s*inset\(0 var\(--nav-shift\)\)/);
  });

  it("under forced colours, outlines the capsule rather than the whole box", () => {
    // A transparent border is drawn there, so the pixel is padding instead,
    // the box the same size, and the halves reach the box's edge.
    const bar = rule(".nav, .nav[data-stuck]", forced());
    expect(bar).toMatch(/border-width:\s*0;/);
    expect(bar).toMatch(/padding:\s*calc\(var\(--nav-padding-stuck\) \+ 1px\)/);
    expect(rule(".frame", forced())).toMatch(
      /inset-block:\s*0; inline-size:\s*calc\(50% \+ var\(--nav-frame-overlap\)\)/,
    );
    expect(rule(".frameStart", forced())).toMatch(/inset-inline-start:\s*0/);
    expect(rule(".frameEnd", forced())).toMatch(/inset-inline-end:\s*0/);
  });
});
