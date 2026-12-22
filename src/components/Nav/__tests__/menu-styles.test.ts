import { compile } from "sass";
import { join } from "node:path";

import { NAV_LINKS } from "../../../lib/nav-links";
import { SOLUTION_SLUGS } from "../../../sanity/content";

// The Solutions menu's choreography is all CSS, which jsdom does not apply: held here, compiled.

// One line, single spaces: Sass breaks long values across lines.
const css = compile(join(__dirname, "../Nav.module.scss")).css.replace(/\s+/g, " ");

/** Every @media block with this query, joined: the bands open several. */
function media(query: string) {
  const blocks: string[] = [];
  for (let start = css.indexOf(`@media ${query}`); start !== -1;) {
    let depth = 0;
    let end = css.indexOf("{", start);
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      if (css[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    blocks.push(css.slice(start, end + 1));
    start = css.indexOf(`@media ${query}`, end);
  }
  if (!blocks.length) throw new Error(`no @media ${query}`);
  return blocks.join(" ");
}

/** The declarations of every rule whose selector list matches, exactly. */
function rule(selector: string, within = css) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/,\s*/g, ",\\s*");
  const found = [...within.matchAll(new RegExp(`(?:^|[{}\\s])${escaped}\\s*\\{([^{}]*)\\}`, "g"))];
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return found.map((match) => match[1]).join(" ");
}

const atLg = (selector: string) => rule(selector, media("(min-width: 1024px)"));
const belowLg = (selector: string) => rule(selector, media("(max-width: 1023px)"));
const reduce = () => media("(prefers-reduced-motion: reduce)");
const short = () => media("(max-width: 1023px) and (max-height: 20rem)");

// The longest list an item's place is counted in: the bar's links, or the
// menu's solutions, which are those with a page of their own.
const LONGEST = Math.max(NAV_LINKS.length, SOLUTION_SLUGS.length);

describe("Nav.module.scss: each item's place in its list", () => {
  it("is its index from nought, for the bar's links, the menu and the phone's sub-menu", () => {
    for (let place = 1; place <= LONGEST; place += 1) {
      expect(rule(`:is(.item, .menuItem, .subItem):nth-child(${place})`)).toContain(
        `--link-index: ${place - 1};`,
      );
    }
  });

  it("sizes the bar's two lockups from its own tokens, as their size attributes do", () => {
    // Logo sets no style attribute (2026-12-04): each lockup's drawn height comes from here.
    expect(rule(".brandMark")).toContain("--logo-size: var(--nav-mark-size);");
    expect(rule(".brandFull")).toContain("--logo-size: var(--nav-lockup-size);");
    expect(css).toContain("--nav-mark-size: 24px;");
    expect(css).toContain("--nav-lockup-size: 19.2px;");
  });

  it("covers every solution the menu can hold and every link in the bar, and no more", () => {
    // Short, an item would take the stagger's default and arrive with the first;
    // past the longest list, a rule would match nothing.
    expect(css).toContain(`:is(.item, .menuItem, .subItem):nth-child(${LONGEST})`);
    expect(css).not.toContain(`:is(.item, .menuItem, .subItem):nth-child(${LONGEST + 1})`);
  });
});

describe("Nav.module.scss: the Solutions menu", () => {
  describe("tokens", () => {
    test("the panel floats 8px under the tall bar", () => {
      expect(rule(".nav")).toMatch(/--nav-menu-gap:\s*8px/);
    });

    test("its stagger spreads eight items over the phone menu's three-link window", () => {
      expect(rule(".nav")).toMatch(
        /--nav-menu-step:\s*calc\(var\(--nav-stagger-step\) \* 3 \/ 8\)/,
      );
      expect(rule(".nav")).toMatch(
        /--nav-menu-step-out:\s*calc\(var\(--nav-stagger-step-out\) \* 3 \/ 8\)/,
      );
    });

    test("the phone's swap slides, then resizes, on the duration scale", () => {
      expect(rule(".nav")).toMatch(/--nav-sub-slide:\s*240ms/);
      expect(rule(".nav")).toMatch(/--nav-sub-resize:\s*400ms/);
    });
  });

  test("the panel is not drawn below lg", () => {
    expect(rule(".menu")).toMatch(/display:\s*none/);
  });

  describe("from lg", () => {
    test("it is exactly the capsule's width, on the page's centre, in both states", () => {
      const menu = atLg(".menu");
      expect(menu).toMatch(/position:\s*absolute/);
      expect(menu).toMatch(/inline-size:\s*var\(--nav-stuck-size\)/);
      expect(menu).toMatch(/inset-inline-start:\s*50%/);
      // Back by half along the inline axis: rightwards in Arabic (--inline-sign).
      expect(menu).toMatch(
        /translate:\s*calc\(-50% \* var\(--inline-sign\)\) var\(--nav-menu-gap\)/,
      );
      // The capsule's own width is the same token (shrink-styles.test.ts).
      expect(atLg(".nav")).toMatch(/min\(var\(--nav-stuck-size\), 100cqi \+ 2px\)/);
    });

    test("hangs just below the bar's 1px frame", () => {
      expect(atLg(".menu")).toMatch(/inset-block-start:\s*calc\(100% \+ 1px\)/);
    });

    test("is frosted glass, square, as the capsule is", () => {
      const menu = atLg(".menu");
      expect(menu).toMatch(/background-color:\s*var\(--glass-bg/);
      expect(menu).toMatch(/border-radius:\s*0/);
    });

    test("opens by its height, as the phone menu does, and is hidden while shut", () => {
      const menu = atLg(".menu");
      expect(menu).toMatch(/display:\s*grid/);
      expect(menu).toMatch(/grid-template-rows:\s*0fr/);
      expect(menu).toMatch(/visibility:\s*hidden/);
      const open = atLg(".nav[data-menu] .menu");
      expect(open).toMatch(/grid-template-rows:\s*1fr/);
      expect(open).toMatch(/visibility:\s*visible/);
    });

    test("opens on the phone menu's duration and curve, and at once", () => {
      const open = atLg(".nav[data-menu] .menu");
      expect(open).toMatch(/transition-duration:\s*var\(--nav-expand-duration\)/);
      expect(open).toMatch(/transition-delay:\s*0s/);
      expect(atLg(".menu")).toMatch(/transition-timing-function:\s*var\(--nav-expand-ease\)/);
    });

    test("opened by the keyboard, it shows at once, while the gap still rides the shrink", () => {
      expect(atLg(".nav[data-menu=focus] .menu")).toMatch(
        /transition-duration:\s*0s, var\(--nav-stuck-duration\), var\(--nav-stuck-duration\), 0s/,
      );
      const items = atLg(".nav[data-menu=focus] .menuItem, .nav[data-menu=focus] .menuMedia");
      expect(items).toMatch(/transition-delay:\s*0s/);
      expect(items).toMatch(/transition-duration:\s*0s/);
    });

    test("closes after its items have left, then hides once folded", () => {
      const menu = atLg(".menu");
      expect(menu).toMatch(
        /transition-property:\s*grid-template-rows, translate, border-color, visibility/,
      );
      expect(menu).toMatch(
        /transition-delay:\s*var\(--nav-collapse-hold\), 0s, 0s, calc\(var\(--nav-collapse-hold\) \+ var\(--nav-collapse-duration\)\)/,
      );
    });

    test("closes its gap and drops the frame between it and the shrunk bar", () => {
      const stuck = atLg(".nav[data-stuck] .menu");
      expect(stuck).toMatch(/translate:\s*calc\(-50% \* var\(--inline-sign\)\) 0/);
      expect(stuck).toMatch(/border-block-start-color:\s*transparent/);
      // The bar's frame is its two halves (shrink-styles.test.ts).
      expect(atLg(".nav[data-menu] .frame")).toMatch(/border-block-end-color:\s*transparent/);
    });

    describe("one glass for the capsule and the panel", () => {
      test("the capsule's glass is a layer behind it, not the header's own ground", () => {
        // A header with backdrop-filter is a backdrop root: the panel inside
        // could not blur the page (2026-10-28).
        const stuck = atLg(".nav[data-stuck]");
        expect(stuck).toMatch(/(^|;)\s*backdrop-filter:\s*none/);
        expect(stuck).toMatch(/background-color:\s*transparent/);
        const layer = atLg(".nav::after");
        expect(layer).toMatch(
          /backdrop-filter:\s*blur\(var\(--glass-blur\)\) saturate\(var\(--glass-saturate\)\)/,
        );
        expect(layer).toMatch(/background-color:\s*var\(--glass-bg\)/);
        expect(layer).toMatch(/z-index:\s*-2/);
        expect(layer).toMatch(/pointer-events:\s*none/);
      });

      test("sits inside the frames, so it never paints over a border", () => {
        // At -1px it covered the bar's frame, which then read unlike the panel's.
        expect(atLg(".nav::after")).toMatch(/inset:\s*0/);
      });

      test("fades in with the capsule and out on the way back, as the glass did", () => {
        expect(atLg(".nav::after")).toMatch(/opacity:\s*0/);
        expect(atLg(".nav[data-stuck]::after")).toMatch(/opacity:\s*1/);
        // Whichever way the bar is going: --nav-glass-fade is the bar's own.
        expect(atLg(".nav::after")).toMatch(/transition-duration:\s*var\(--nav-glass-fade\)/);
        expect(atLg(".nav[data-stuck]")).toMatch(/--nav-glass-fade:\s*var\(--nav-stuck-duration\)/);
        expect(css).toMatch(/--nav-glass-fade:\s*var\(--nav-expand-back-duration\)/);
      });

      test("reaches down over the open panel in BOTH states of the bar", () => {
        // Only once stuck, it was a curtain over a bar collapsing on an open menu (2026-11-04).
        expect(atLg(".nav[data-menu]::after")).toMatch(/--nav-reach:\s*1/);
        expect(() => atLg(".nav[data-stuck][data-menu]::after")).toThrow();
        const layer = atLg(".nav::after");
        expect(layer).toMatch(/--nav-reach:\s*0/);
        expect(layer).toMatch(/inset-block-end:\s*calc\(-1 \* var\(--nav-reach-block\)\)/);
      });

      test("its foot is the panel's foot in every frame of the fold", () => {
        // Only the height scales with the fold; scaling all three left it 2px short (2026-11-04).
        const reach = atLg(".nav::after").match(/--nav-reach-block:\s*calc\(([^;]*)\);/)?.[1];
        expect(reach?.replace(/\s+/g, " ").trim()).toBe(
          "min(1, var(--nav-reach) * 1000000) * (2px + var(--nav-reach-gap)) + var(--nav-reach) * var(--nav-menu-block, 0px)",
        );
        const foot = (r: number, gap: number, block: number) =>
          Math.min(1, r * 1000000) * (2 + gap) + r * block;
        const panel = (r: number, gap: number, block: number) => 2 + gap + r * block;
        for (const r of [0.00001, 0.001, 0.01, 0.05, 0.25, 0.5, 0.75, 1]) {
          for (const gap of [0, 4, 8]) expect(foot(r, gap, 360)).toBeCloseTo(panel(r, gap, 360));
        }
        // And nothing at all once it is shut.
        expect(foot(0, 8, 360)).toBe(0);
      });

      test("the gap in that sum closes with the panel's own translate", () => {
        const layer = atLg(".nav::after");
        expect(layer).toMatch(/--nav-reach-gap:\s*var\(--nav-menu-gap\)/);
        expect(atLg(".nav[data-stuck]::after")).toMatch(/--nav-reach-gap:\s*0px/);
        const registered = css.match(/@property --nav-reach-gap \{([^}]*)\}/);
        expect(registered?.[1]).toMatch(/syntax:\s*"<length>"/);
        expect(registered?.[1]).toMatch(/inherits:\s*false/);
        // The third transition: the same duration and curve as .menu's translate.
        expect(layer).toMatch(/transition-property:\s*opacity, --nav-reach, --nav-reach-gap/);
        expect(layer).toMatch(
          /transition-duration:\s*var\(--nav-glass-fade\), var\(--nav-collapse-duration\), var\(--nav-stuck-duration\)/,
        );
      });

      test("the panel's own glass crosses with the capsule's, on the same clock", () => {
        const panel = atLg(".menu");
        expect(panel).toMatch(
          /transition-property:\s*grid-template-rows, translate, border-color, visibility, background-color, -webkit-backdrop-filter, backdrop-filter/,
        );
        const fade = /var\(--nav-glass-fade\), var\(--nav-glass-fade\), var\(--nav-glass-fade\)/;
        expect(panel).toMatch(fade);
        for (const state of [".nav[data-menu] .menu", ".nav[data-menu=focus] .menu"]) {
          expect(atLg(state)).toMatch(fade);
        }
      });

      test("every timing list has one entry per property, or it wraps round", () => {
        // The build adds a prefixed backdrop-filter, and a short list wraps round (2026-11-04).
        const count = (list?: string) => {
          let depth = 0;
          let commas = 0;
          for (const c of list ?? "") {
            if (c === "(") depth += 1;
            if (c === ")") depth -= 1;
            if (c === "," && depth === 0) commas += 1;
          }
          return commas + 1;
        };
        const entry = (block: string, name: string) =>
          block.match(new RegExp(`${name}:\\s*([^;]*);`))?.[1];
        const panel = atLg(".menu");
        const properties = count(entry(panel, "transition-property"));
        expect(properties).toBe(7);
        for (const name of [
          "transition-duration",
          "transition-delay",
          "transition-timing-function",
        ]) {
          expect(count(entry(panel, name))).toBe(properties);
        }
        for (const state of [".nav[data-menu] .menu", ".nav[data-menu=focus] .menu"]) {
          expect(count(entry(atLg(state), "transition-duration"))).toBe(properties);
        }
      });

      test("the reach is a registered number, so it interpolates", () => {
        // Unregistered, a custom property flips at the end of its transition.
        const registered = css.match(/@property --nav-reach \{([^}]*)\}/);
        expect(registered?.[1]).toMatch(/syntax:\s*"<number>"/);
        expect(registered?.[1]).toMatch(/initial-value:\s*0/);
        expect(registered?.[1]).toMatch(/inherits:\s*false/);
      });

      test("below the bar's foot it is only the panel's width", () => {
        // Unclipped, a menu joining a shrinking bar hung its full width of glass (2026-10-28).
        const layer = atLg(".nav::after");
        expect(layer).toMatch(/--nav-reach-foot:\s*calc\(100% - var\(--nav-reach-block\)\)/);
        expect(layer).toMatch(
          /--nav-reach-start:\s*max\(0px, calc\(50% - var\(--nav-stuck-size\) \/ 2 \+ 1px\)\)/,
        );
        expect(layer).toMatch(
          /--nav-reach-end:\s*min\(100%, calc\(50% \+ var\(--nav-stuck-size\) \/ 2 - 1px\)\)/,
        );
        expect(layer).toMatch(
          /clip-path:\s*polygon\(var\(--nav-shift\) 0, calc\(100% - var\(--nav-shift\)\) 0, calc\(100% - var\(--nav-shift\)\) var\(--nav-reach-foot\), var\(--nav-reach-end\) var\(--nav-reach-foot\), var\(--nav-reach-end\) 100%, var\(--nav-reach-start\) 100%, var\(--nav-reach-start\) var\(--nav-reach-foot\), var\(--nav-shift\) var\(--nav-reach-foot\)\)/,
        );
      });

      test("on the panel's own clock both ways, so the two move as one", () => {
        const closed = atLg(".nav::after");
        expect(closed).toMatch(/transition-property:\s*opacity, --nav-reach/);
        expect(closed).toMatch(/transition-delay:\s*0s, var\(--nav-collapse-hold\), 0s/);
        expect(closed).toMatch(
          /transition-timing-function:\s*var\(--nav-stuck-ease\), var\(--nav-expand-ease\), var\(--nav-stuck-ease\)/,
        );
        expect(closed).toMatch(/var\(--nav-collapse-duration\)/);
        const open = atLg(".nav[data-menu]::after");
        expect(open).toMatch(
          /transition-duration:\s*var\(--nav-glass-fade\), var\(--nav-expand-duration\), var\(--nav-stuck-duration\)/,
        );
        expect(open).toMatch(/transition-delay:\s*0s/);
        // The panel's rows: the same values.
        expect(atLg(".nav[data-menu] .menu")).toMatch(/var\(--nav-expand-duration\)/);
        expect(atLg(".menu")).toMatch(/var\(--nav-collapse-hold\)/);
      });

      test("and at once when the keyboard opened it, as the panel does", () => {
        expect(atLg(".nav[data-menu=focus]::after")).toMatch(
          /transition-duration:\s*var\(--nav-glass-fade\), 0s, var\(--nav-stuck-duration\)/,
        );
      });

      test("joined, the panel has no glass of its own", () => {
        const joined = atLg(".nav[data-stuck] .menu");
        expect(joined).toMatch(/background-color:\s*transparent/);
        expect(joined).toMatch(/(^|;)\s*backdrop-filter:\s*none/);
      });
    });

    test("joined, no shadow crosses the seam", () => {
      expect(atLg(".nav[data-menu] .frame")).toMatch(/box-shadow:\s*none/);
      expect(atLg(".nav[data-stuck] .menu")).toMatch(/clip-path:\s*inset\(0 -48px -48px\)/);
    });

    test("and the grain reaches over both clear frame rows at the seam", () => {
      expect(atLg(".nav[data-menu]::before")).toMatch(/inset-block-end:\s*-1px/);
      expect(atLg(".nav[data-stuck] .menu::before")).toMatch(/inset-block-start:\s*-1px/);
    });

    test("the gap and frame move on the bar's own shrink clock", () => {
      expect(atLg(".menu")).toMatch(
        /transition-duration:\s*var\(--nav-collapse-duration\), var\(--nav-stuck-duration\), var\(--nav-stuck-duration\), 0s/,
      );
    });

    test("bridges the gap to the bar, so the pointer crossing it stays in the item", () => {
      const bridge = atLg(".menu::after");
      expect(bridge).toMatch(/inset-block-end:\s*100%/);
      expect(bridge).toMatch(
        /block-size:\s*calc\(var\(--nav-menu-gap\) \+ 1px \+ var\(--nav-padding-stuck\)\)/,
      );
    });

    test("the row the 0fr sizes carries no padding, which would survive it", () => {
      const inner = atLg(".menuInner");
      expect(inner).toMatch(/min-block-size:\s*0/);
      expect(inner).toMatch(/overflow:\s*clip/);
      expect(inner).not.toMatch(/padding/);
    });

    test("lays the list and the picture out as the Figma does", () => {
      const body = atLg(".menuBody");
      expect(body).toMatch(/display:\s*flex/);
      expect(body).toMatch(/gap:\s*48px/);
      expect(body).toMatch(/padding-block:\s*32px 12px/);
      expect(body).toMatch(/padding-inline:\s*12px/);
      expect(atLg(".menuList")).toMatch(/gap:\s*12px/);
      expect(atLg(".menuMedia")).toMatch(/flex:\s*1/);
    });

    test("marks the solution in hand with brown-200", () => {
      expect(atLg(".menuLink[data-shown]")).toMatch(/background-color:\s*var\(--nav-shown-bg\)/);
      expect(rule(".nav")).toMatch(/--nav-shown-bg:\s*var\(--brown-200\)/);
    });

    test("fades the pictures over one another", () => {
      expect(atLg(".menuImage")).toMatch(/opacity:\s*0/);
      expect(atLg(".menuImage")).toMatch(/object-fit:\s*cover/);
      expect(atLg(".menuImage[data-shown]")).toMatch(/opacity:\s*1/);
    });

    test("items arrive once the panel is 90% open, one step apart", () => {
      const open = atLg(".nav[data-menu] .menuItem, .nav[data-menu] .menuMedia");
      expect(open).toMatch(/opacity:\s*1/);
      expect(open).toMatch(
        /transition-delay:\s*calc\(var\(--nav-expand-duration\) \* 0\.9 \+ var\(--link-index, 0\) \* var\(--nav-menu-step\)\)/,
      );
    });

    test("and leave in reverse, last first", () => {
      const closed = atLg(".menuItem, .menuMedia");
      expect(closed).toMatch(/opacity:\s*0/);
      expect(closed).toMatch(/transform:\s*translateY\(var\(--nav-link-rise\)\)/);
      expect(closed).toMatch(
        /transition-delay:\s*calc\(\(7 - var\(--link-index, 7\)\) \* var\(--nav-menu-step-out\)\)/,
      );
    });

    test("keeps the phone's solutions out and its wrapper invisible to layout", () => {
      expect(atLg(".sub")).toMatch(/display:\s*none/);
      expect(atLg(".main")).toMatch(/display:\s*contents/);
    });
  });

  describe("below lg", () => {
    test("the solutions and the links each have their own 0fr/1fr row", () => {
      expect(belowLg(".sub, .main")).toMatch(/display:\s*grid/);
      expect(belowLg(".sub")).toMatch(/grid-template-rows:\s*0fr/);
      expect(belowLg(".main")).toMatch(/grid-template-rows:\s*1fr/);
      expect(belowLg(".nav[data-sub] .sub")).toMatch(/grid-template-rows:\s*1fr/);
      expect(belowLg(".nav[data-sub] .main")).toMatch(/grid-template-rows:\s*0fr/);
    });

    test("the height changes only once the leaving side has slid away", () => {
      const rows = belowLg(".sub, .main");
      expect(rows).toMatch(/transition-property:\s*grid-template-rows/);
      expect(rows).toMatch(/transition-duration:\s*var\(--nav-sub-resize\)/);
      expect(rows).toMatch(/transition-delay:\s*var\(--nav-sub-slide\)/);
    });

    test("the links leave to the left at once", () => {
      const away = belowLg(".nav[data-sub] .panelLinks");
      // Towards the start edge: the right in Arabic.
      expect(away).toMatch(/translate:\s*calc\(-100% \* var\(--inline-sign\)\) 0/);
      expect(away).toMatch(/opacity:\s*0/);
      expect(away).toMatch(/transition-delay:\s*0s/);
    });

    test("the solutions arrive from the right once the height has nearly settled", () => {
      expect(belowLg(".subInner")).toMatch(/translate:\s*calc\(100% \* var\(--inline-sign\)\) 0/);
      const arrive = belowLg(".nav[data-sub] .subInner");
      expect(arrive).toMatch(/translate:\s*0 0/);
      expect(arrive).toMatch(/opacity:\s*1/);
      expect(arrive).toMatch(
        /transition-delay:\s*calc\(var\(--nav-sub-slide\) \+ var\(--nav-sub-resize\) \* 0\.9\)/,
      );
    });

    test("Back runs it in reverse: the links return after the height", () => {
      expect(belowLg(".panelLinks")).toMatch(
        /transition-delay:\s*calc\(var\(--nav-sub-slide\) \+ var\(--nav-sub-resize\) \* 0\.9\)/,
      );
    });

    test("the solutions run the panel's full width and scroll on a short screen", () => {
      expect(belowLg(".sub")).toMatch(/align-self:\s*stretch/);
      const inner = belowLg(".subInner");
      expect(inner).toMatch(/max-block-size:\s*var\(--nav-sub-max\)/);
      expect(inner).toMatch(/overflow-y:\s*auto/);
    });

    test("the picture sits on top and the eight are centred below it", () => {
      expect(belowLg(".subMedia")).toMatch(/order:\s*-1/);
      expect(belowLg(".subList")).toMatch(/align-items:\s*center/);
    });

    test("Back sits on the start edge, with no side padding", () => {
      const back = belowLg(".back");
      expect(back).toMatch(/align-self:\s*flex-start/);
      expect(back).toMatch(/padding-inline:\s*0/);
    });

    test("a sideways finger on the picture is the swipe, up and down the page's", () => {
      expect(belowLg(".subMedia")).toMatch(/touch-action:\s*pan-y/);
    });

    test("marks the solution in hand, as the desktop panel does", () => {
      expect(belowLg(".subLink[data-shown]")).toMatch(/background-color:\s*var\(--nav-shown-bg\)/);
    });
  });

  // 1280 by 1024 at 400% zoom is a page 320 by 256 (WCAG 1.4.10).
  describe("below lg, on a very short screen", () => {
    test("both sides scroll, in all the room above the bar and its gutters", () => {
      expect(rule(".nav", short())).toMatch(
        /--nav-sub-max:\s*calc\( ?100svh - var\(--nav-bar-block-size\) - 2 \* var\(--nav-float-inset\) - env\(safe-area-inset-bottom\) ?\)/,
      );
      const links = rule(".panelLinks", short());
      expect(links).toMatch(/max-block-size:\s*var\(--nav-sub-max\)/);
      expect(links).toMatch(/overflow-y:\s*auto/);
      expect(rule(".main", short())).toMatch(/align-self:\s*stretch/);
    });

    test("only the two drawings are left out: no link, and not Back", () => {
      expect(rule(".subMedia, .panelFooter", short())).toMatch(/display:\s*none/);
      expect(short().match(/display:\s*none|visibility:\s*hidden/g)).toHaveLength(1);
    });

    test("the 0fr children keep no padding, which would hold a shut row open", () => {
      for (const child of [".panelLinks", ".subInner"]) {
        expect(rule(child, short())).not.toMatch(/padding/);
      }
    });

    test("a screen taller than 320px keeps the menu as it was", () => {
      expect(rule(".nav")).toMatch(/--nav-sub-max:\s*calc\(100svh - 14rem\)/);
      const taller = css.replace(short(), "");
      expect(taller).not.toBe(css);
      expect(rule(".panelLinks", taller)).not.toMatch(/max-block-size|overflow/);
      expect(rule(".panelFooter", taller)).toMatch(/display:\s*flex/);
      expect(rule(".panelFooter", taller)).not.toMatch(/display:\s*none/);
      expect(rule(".subMedia", taller)).toMatch(/display:\s*block/);
    });
  });

  describe("under reduced motion", () => {
    test("no delay survives in either direction, on either side", () => {
      for (const selector of [
        ".menu",
        ".menuItem",
        ".nav[data-menu] .menu",
        ".nav[data-menu] .menuItem",
        ".sub",
        ".main",
        ".panelLinks",
        ".subInner",
        ".nav[data-sub] .subInner",
        ".nav[data-sub] .panelLinks",
      ]) {
        expect(reduce()).toMatch(
          new RegExp(
            `${selector.replace(/[.[\]]/g, "\\$&")},[^{]*\\{\\s*transition-delay:\\s*0s|${selector.replace(/[.[\]]/g, "\\$&")}\\s*\\{\\s*transition-delay:\\s*0s`,
          ),
        );
      }
    });

    test("the items do not rise", () => {
      expect(reduce()).toMatch(/\.menuItem,\s*\.menuMedia\s*\{\s*transform:\s*none/);
    });
  });

  test("stays within the project's selector limits", () => {
    const selectors = css.match(/[^{};]+(?=\{)/g) ?? [];
    for (const selector of selectors.filter((s) => /menu|sub|main|back/.test(s))) {
      expect(selector).not.toMatch(/#/);
      for (const part of selector.split(",")) {
        // A ::pseudo-element counts as a type, not toward the 0,3,0 limit.
        const classes = (part.match(/\.[\w-]+|\[[^\]]+\]|(?<!:):(?!:)[\w-]+/g) ?? []).length;
        expect(classes).toBeLessThanOrEqual(3);
      }
    }
  });
});
