import { compile } from "sass";
import { join } from "node:path";
import { NAV_LINKS } from "../../../lib/nav-links";

/**
 * The bar over dark ground (Nav.module.scss, checklist 71): its row drawn a
 * second time in light ink on dark glass, cut to the page's dark boxes by
 * ground.ts and moved with the page by a scroll timeline. jsdom applies no
 * stylesheet; e2e/nav-dark-ground.spec.ts measures what is painted, and this
 * pins the rules that measurement relies on.
 */

// One line, single spaces: Sass breaks long values across lines.
const css = compile(join(__dirname, "../Nav.module.scss")).css.replace(/\s+/g, " ");

/** The blocks opened by exactly this at-rule, joined. */
function within(at: string, source = css) {
  const blocks: string[] = [];
  for (let start = source.indexOf(`${at} {`); start !== -1;) {
    let depth = 0;
    let end = source.indexOf("{", start);
    for (; end < source.length; end += 1) {
      if (source[end] === "{") depth += 1;
      if (source[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    blocks.push(source.slice(start, end + 1));
    start = source.indexOf(`${at} {`, end);
  }
  if (!blocks.length) throw new Error(`no ${at}`);
  return blocks.join(" ");
}

/** The declarations of every rule for exactly this selector, joined. */
function rule(selector: string, source = css) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = [...source.matchAll(new RegExp(`[{}] ${escaped} \\{([^{}]*)\\}`, "g"))];
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return found.map((match) => match[1]).join(" ");
}

const LIGHT = [
  "--nav-ink: var(--color-text-inverse);",
  "--nav-link-ink: var(--color-text-inverse);",
  "--nav-cta-bg: var(--color-bg-surface);",
  "--nav-cta-ink: var(--color-text-primary);",
];
const TIMELINE = "@supports (animation-timeline: scroll())";
const lg = () => within("@media (min-width: 1024px)");
const phone = () => within("@media (max-width: 1023px)");

describe("the bar's light copy", () => {
  it("is light ink and the light button, on the dark glass", () => {
    for (const line of LIGHT) expect(rule(".plane")).toContain(line);
    expect(rule(".inverse::before")).toContain("background-color: var(--glass-dark);");
  });

  it("is cut to nothing and unseen until the page has been read", () => {
    expect(rule(".plane")).toContain("clip-path: inset(100%);");
    expect(rule(".plane")).toContain("opacity: 0;");
  });

  it("takes no press: every control is the real one under it", () => {
    expect(rule(".plane")).toContain("pointer-events: none;");
  });

  it("is off under forced colours, which draw the bar their own way", () => {
    expect(within("@media (forced-colors: active)")).toMatch(/\.plane \{ display: none; \}/);
  });

  describe("following the page", () => {
    it("moves with the page, and the copy in it back against it, pixel for pixel", () => {
      const supports = within(TIMELINE);
      expect(rule(".plane, .inverse", supports)).toContain("animation-name: nav-with-page;");
      expect(rule(".inverse", supports)).toContain("animation-name: nav-against-page;");
      const [, range] = supports.match(/animation-range: 0px (\d+)px;/)!;
      const travel = (name: string) =>
        css.match(
          new RegExp(`@keyframes ${name} \\{.*?to \\{ transform: translateY\\((.*?)\\)`),
        )![1];
      // As far as the range is long, so a pixel scrolled is a pixel moved.
      expect(travel("nav-with-page")).toBe(`-${range}px`);
      expect(travel("nav-against-page")).toBe(`${range}px`);
      // Longer than any page here.
      expect(Number(range)).toBeGreaterThan(50_000);
      expect(supports).toContain("animation-timing-function: linear;");
    });

    it("is transforms alone, which the compositor runs", () => {
      for (const name of ["nav-with-page", "nav-against-page"]) {
        const frames = css.match(
          new RegExp(`@keyframes ${name} (\\{ from \\{.*?\\} to \\{.*?\\} \\})`),
        )!;
        const moved = frames[1]!.match(/[a-z-]+(?=: )/g)!;
        expect(new Set(moved)).toEqual(new Set(["transform"]));
      }
    });

    it("is not stopped by reduced motion: the edge goes where the visitor scrolls", () => {
      expect(within("@media (prefers-reduced-motion: reduce)")).not.toMatch(/\.plane|\.inverse/);
      const moving = css.slice(0, css.indexOf(TIMELINE));
      expect(moving.split("{").length - moving.split("}").length).toBe(1);
    });
  });

  describe("when it shows", () => {
    it("from lg, once the bar is glass, and only where the bar is not one colour whole", () => {
      const shown = ".nav[data-stuck]:not([data-ground]) .plane";
      expect(rule(shown, within(TIMELINE, lg()))).toContain("opacity: 1;");
    });

    // An iPhone drew the copy off the bar in a fast scroll (2026-12-21).
    it("never below lg, where the bar turns whole", () => {
      expect(rule(".plane", phone())).toBe(" display: none; ");
      expect(phone()).not.toContain(TIMELINE);
      expect(phone()).not.toContain(".inverse");
    });

    it("never where CSS cannot follow the scroll, but over a solution's picture at rest", () => {
      const outside = css.split(within(TIMELINE, lg())).join("");
      const showing = outside.match(/[^{}]*\.plane \{[^{}]*opacity: 1;/g) ?? [];
      expect(showing).toHaveLength(1);
      expect(showing[0]).toContain("[data-solution-picture]");
      expect(showing[0]).toContain(":not([data-stuck])");
    });
  });

  describe("lying exactly on the bar", () => {
    it("from lg starts at the screen's top, with the bar's own columns", () => {
      expect(rule(".plane", lg())).toContain(
        "inset-block-start: calc(-1 * (var(--nav-stuck-inset) + 1px));",
      );
      expect(rule(".inverse", lg())).toContain("inset-block-start: var(--nav-stuck-inset);");
      const columns = (selector: string) =>
        rule(selector, lg()).match(/grid-template-columns: ([^;]+);/)?.[1];
      expect(columns(".inverse")).toBeDefined();
      expect(columns(".inverse")).toBe(columns(".nav"));
    });

    // Both were on the mark's wrapper and on the svg in it, which shares the
    // class: the second margin hung the mark 4px low (2026-12-19).
    it("gives the mark's margin to the row's own child, never the svg in it too", () => {
      expect(phone()).toContain(".nav > .brandMark, .toggle, .ctaSlot {");
    });
  });

  it("rolls its links with the real ones under it, and never under reduced motion", () => {
    const moving = within("@media (prefers-reduced-motion: no-preference)");
    for (const n of NAV_LINKS.keys()) {
      expect(moving).toContain(
        `.nav:has(.item:nth-child(${n + 1}) > .link:is(:hover, :focus)) .inverse li:nth-child(${n + 1}) { --roll-char: translateY(-1lh); }`,
      );
    }
    expect(css.match(/--roll-char/g)).toHaveLength(NAV_LINKS.length);
    const roll = compile(join(__dirname, "../../RollingText/RollingText.module.scss")).css;
    expect(roll).toMatch(/transform: var\(--roll-char, none\);/);
  });
});

describe("the bar and its menu as one sheet over dark ground", () => {
  const OVER = "--nav-glass-over: var(--glass-dark);";
  const menu = ".nav[data-ground=dark] .menu";
  const stuck = ".nav[data-ground=dark][data-stuck]";
  const bar = ".nav[data-ground=dark]";

  it.each([
    ["the desktop menu, at rest or stuck", menu, () => css],
    ["the capsule from lg", stuck, lg],
    ["the capsule below lg", bar, phone],
  ])("%s takes the light ink", (_what, selector, source) => {
    for (const line of LIGHT) expect(rule(selector, source())).toContain(line);
    // The picked solution's ground, brown-200 on the light glass.
    expect(rule(selector, source())).toContain("--nav-shown-bg: var(--brown-700);");
  });

  it("leaves the bar at rest from lg alone: it has no glass to turn", () => {
    expect(() => rule(bar, lg())).toThrow();
  });

  it("lays the dark glass over the light one, but not under forced colours", () => {
    expect(css.split(OVER)).toHaveLength(4);
    const forced = css.match(/@media [^{]*not \(forced-colors: active\)[^{]*\{[^{}]*\{[^{}]*/g)!;
    expect(forced.filter((block) => block.includes(OVER))).toHaveLength(3);
  });

  it("fades from one set of colours to the other on a phone", () => {
    const colours = LIGHT.map((line) => line.split(":")[0]!).filter((c) => c !== "--nav-link-ink");
    const faded = [...colours, "--nav-glass-over"];
    expect(rule(".nav", phone())).toContain(`transition-property: ${faded.join(", ")};`);
    // Only a registered property is anything but a jump.
    for (const name of faded) {
      expect(css).toContain(
        `@property ${name} { syntax: "<color>"; inherits: true; initial-value: transparent; }`,
      );
    }
  });

  it("is on every sheet of the glass, and off the joined panel, whose glass is the capsule's", () => {
    expect(rule(".nav")).toContain("--nav-glass-over: transparent;");
    const laid = "background-image: linear-gradient(var(--nav-glass-over), var(--nav-glass-over));";
    expect(css.split(laid)).toHaveLength(4);
    expect(rule(".nav[data-stuck] .menu", lg())).toContain("background-image: none;");
  });
});

describe("the homepage's hero, under the bar at rest", () => {
  it("gives it the light ink from lg, JavaScript or not", () => {
    const rest = ":where(:root:has([data-hero])) .nav:not([data-stuck])";
    for (const line of LIGHT) expect(rule(rest, lg())).toContain(line);
  });
});
