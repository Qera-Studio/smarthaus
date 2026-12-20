import { compile } from "sass";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import DRAWINGS from "../drawings.json";

/**
 * The process cards' stylesheet contract, on the compiled CSS. jsdom applies
 * no CSS Modules, so this is where the layout is held: one column on a phone
 * and a row from md, the title's glide under a pointer, and the drawings'
 * motion, every part of it done inside five seconds.
 * e2e/process-cards.spec.ts measures it drawn.
 */

const SOURCE = join(__dirname, "../ProcessCards.module.scss");
const compiled = compile(SOURCE).css;
const css = compiled.slice(compiled.indexOf("@layer components {"));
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

const md = () => media("(min-width: 768px)");

describe("ProcessCards.module.scss", () => {
  describe("the project's rules", () => {
    test("everything is in the components layer", () => {
      expect(css.trimStart().startsWith("@layer components")).toBe(true);
      expect(css.match(/@layer\s+\w+/g)).toEqual(["@layer components"]);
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

  // Shivanshu, 2026-12-20: on the homepage, above the hardware carousel.
  describe("the cards", () => {
    test("pad and lead the section as the hardware's beside it, so the page keeps one rhythm", () => {
      expect(rule(".section")).toMatch(/padding-block:\s*96px/);
      expect(rule(".lead")).toMatch(/margin-block-end:\s*clamp\(48px, ?8vw, ?80px\)/);
    });

    // 2026-12-12: section titles sit at the start; only the closing bands centre.
    test("set the heading as every section's, at the start, its line in the softer ink", () => {
      const heading = rule(".heading");
      expect(heading).toMatch(/font-size:\s*var\(--heading-section\)/);
      expect(heading).toMatch(/color:\s*var\(--color-text-primary\)/);
      expect(rule(".subtext")).toMatch(/font-size:\s*var\(--type-body-lg\)/);
      expect(rule(".subtext")).toMatch(/color:\s*var\(--color-text-secondary\)/);
      expect(flat).not.toMatch(/text-align/);
    });

    // 300 elements the homepage's first paint does not need (2026-12-20).
    test("skips a drawing until it is near, in a box of every drawing's own shape", () => {
      expect(rule(".drawing")).toMatch(/content-visibility:\s*auto/);
      const [, width, height] = rule(".drawing").match(/aspect-ratio:\s*(\d+) ?\/ ?(\d+)/)!;
      for (const svg of Object.values(DRAWINGS)) {
        expect(svg).toContain(`viewBox='0 0 ${width} ${height}'`);
      }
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
      expect(step).toMatch(/border-color:\s*var\(--cards-rule\)/);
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
      expect(
        md()
          .match(/\.step\s*\{[^}]*\}/g)!
          .join(" "),
      ).not.toMatch(/padding/);
      expect(flat).not.toMatch(/@media \(min-width: (?:1024|1280)px\)/);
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
      const svg = rule(".drawing svg");
      expect(svg).toMatch(/inline-size:\s*100%/);
      expect(svg).toMatch(/block-size:\s*auto/);
    });

    // Drawn inline (2026-12-19): a block, so no line's descent sits under it.
    test("sets the inline drawing as a block, with no gap under it", () => {
      expect(rule(".drawing svg")).toMatch(/display:\s*block/);
    });

    test("rings a focused card as every control is", () => {
      expect(flat).toMatch(
        /\.step:focus-visible \{ outline: 2px solid var\(--color-border-focus\);/,
      );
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

  // A process card's title stands large at its foot, and under a pointer
  // glides up and comes down to its own size while the line fades in under it
  // a letter at a time (Shivanshu, 2026-12-19; the box that grew over the
  // cards is gone). e2e/process-cards.spec.ts measures it drawn.
  describe("under a pointer", () => {
    const hover = () => media("(hover: hover) and (prefers-reduced-motion: no-preference) {");
    const OVER = ".step:is(:hover, :focus-visible)";

    test("grows no box over a card, and turns no colour over", () => {
      expect(compiled).not.toMatch(/solution-box|clip-path|invert\(/);
      expect(flat).not.toMatch(/\.step::before/);
      expect(hover()).not.toMatch(/(?:^|[;{\s])(?:color|background-color|filter):/);
    });

    test("is never seen on a touch screen or under reduced motion: there the title and line stand", () => {
      expect(outsideMedia()).not.toMatch(/:hover/);
      expect(outsideMedia()).not.toMatch(/\.stepRise|\.stepLetters|::before/);
      const gated = hover().match(/\.step(?:Rise|Letters)/g)!.length;
      expect(flat.match(/\.step(?:Rise|Letters)/g)).toHaveLength(gated);
    });

    test("stands the title at the card's foot, 1.6 times its size, from its start edge", () => {
      // Down by the words' whole height, and back up by the title's own.
      expect(rule(".stepWords")).toMatch(/position:\s*relative/);
      const rise = rule(".stepRise", hover());
      expect(rise).toMatch(/position:\s*absolute/);
      expect(rise).toMatch(/inset:\s*0/);
      expect(rise).toMatch(/translate:\s*0 100%/);
      const title = rule(".stepRise > span", hover());
      expect(title).toMatch(/translate:\s*0 -100%/);
      expect(title).toMatch(/scale:\s*1\.6/);
      expect(title).toMatch(/transform-origin:\s*calc\(50% - 50% \* var\(--inline-sign\)\) 100%/);
    });

    test("wraps a long title before it is drawn large, so it never runs off its card", () => {
      for (const selector of [".stepRise > span", ".stepTitle::before"]) {
        expect(rule(selector, hover())).toMatch(/max-inline-size:\s*calc\(100% ?\/ ?1\.6\)/);
      }
    });

    test("keeps the title's place with a copy no one sees or hears", () => {
      const place = rule(".stepTitle::before", hover());
      expect(place).toMatch(/content:\s*attr\(data-title\)/);
      expect(place).toMatch(/visibility:\s*hidden/);
      expect(place).toMatch(/display:\s*block/);
    });

    test("glides it home under a pointer or focus, to its own size", () => {
      const home = rule(`${OVER} .stepRise, ${OVER} .stepRise > span`, hover());
      expect(home).toMatch(/translate:\s*0 0/);
      expect(home).toMatch(/scale:\s*1(?:;|\s|$)/);
      expect(home).toMatch(/transition-delay:\s*0s/);
    });

    test("moves both halves of the glide by one clock, so it is one straight line", () => {
      const clock = rule(".stepRise, .stepRise > span", hover());
      expect(clock).toMatch(/transition-property:\s*translate, scale/);
      expect(clock).toMatch(/transition-duration:\s*var\(--duration-slower\)/);
      expect(clock).toMatch(/transition-timing-function:\s*var\(--ease-out\)/);
      // Back only once the line has begun to go from under it.
      expect(clock).toMatch(/transition-delay:\s*var\(--duration-instant\)/);
    });

    test("moves nothing in layout: only translate, scale and opacity ever change", () => {
      const moved = [...hover().matchAll(/transition-property:\s*([^;}]+)/g)].flatMap((m) =>
        m[1]!.split(",").map((name) => name.trim()),
      );
      expect(new Set(moved)).toEqual(new Set(["translate", "scale", "opacity"]));
      expect(hover()).not.toMatch(/font-size|display:\s*none/);
    });

    test("never takes the pointer from the line under the title's layer", () => {
      expect(rule(".stepRise", hover())).toMatch(/pointer-events:\s*none/);
    });

    test("hides the line's letters until then, and fades them all out at once", () => {
      // The resting rule alone: rule() would join the one under a pointer.
      const letter = /[{}] \.stepLetters > span \{([^}]*)\}/.exec(hover())![1]!;
      expect(letter).toMatch(/opacity:\s*0/);
      expect(letter).toMatch(/transition-duration:\s*var\(--duration-fast\)/);
      expect(letter).not.toMatch(/transition-delay/);
    });

    test("fades them in one after another, once the title is nearly home", () => {
      const shown = rule(`${OVER} .stepLetters > span`, hover());
      expect(shown).toMatch(/opacity:\s*1/);
      expect(shown).toMatch(
        /transition-delay:\s*calc\( ?var\(--duration-normal\) \+ \(var\(--tens, 0\) \* 10 \+ var\(--ones, 0\)\) \* var\(--turn\) ?\)/,
      );
    });

    // Every letter's turn, as the browser would count it: its ones, and the
    // last tens rule that reaches it.
    test("gives every letter up to 209 a turn of its own, in order", () => {
      const ones = [...hover().matchAll(/:nth-child\(10n ?\+ ?(\d+)\) \{ --ones: (\d+)/g)];
      const tens = [...hover().matchAll(/:nth-child\(n ?\+ ?(\d+)\) \{ --tens: (\d+)/g)];
      const turn = (place: number) =>
        Number(tens.filter(([, from]) => place >= Number(from)).at(-1)?.[2] ?? 0) * 10 +
        Number(ones.find(([, at]) => place % 10 === Number(at))?.[2] ?? 0);
      for (let place = 1; place <= 209; place += 1) expect(turn(place)).toBe(place);
    });

    test("takes Arabic a word at a time, so each word's turn is longer", () => {
      expect(rule(".stepLetters", hover())).toMatch(/--turn:\s*5ms/);
      expect(rule(".stepLetters:lang(ar)", hover())).toMatch(/--turn:\s*35ms/);
    });
  });

  // More of each drawing moves, as its step does (Shivanshu, 2026-12-19).
  // e2e/process-cards.spec.ts plays them in a browser.
  describe("the drawings' motion", () => {
    const motion = () => media("(prefers-reduced-motion: no-preference) {");
    const pointer = () => media("(hover: hover) and (prefers-reduced-motion: no-preference)");

    const svgs = Object.values(DRAWINGS).join("");
    const MARKED = [...new Set([...svgs.matchAll(/data-part='([a-z]+)'/g)].map((m) => m[1]!))];

    /** The rule that moves a part, by the part's name, from the gate. */
    function partRule(part: string) {
      const found = [
        ...motion().matchAll(/\.drawing (\[data-part=[a-z]+\]|:is\([^)]*\)) \{([^}]*)\}/g),
      ].filter(([, selector]) => new RegExp(`\\[data-part=${part}\\]`).test(selector!));
      const body = found.map(([, , declarations]) => declarations).join(" ");
      if (!/animation-name/.test(body)) throw new Error(`no motion for ${part}`);
      return body;
    }

    /** The largest data-order a part carries in the drawings, 0 without one. */
    function lastOrder(part: string) {
      const orders = [
        ...svgs.matchAll(new RegExp(`data-part='${part}' data-order='(\\d+)'`, "g")),
      ].map((m) => Number(m[1]));
      return Math.max(0, ...orders);
    }

    const seconds = (value: string) => Number(/([\d.]+)s/.exec(value)![1]);

    test("moves every part the drawings mark, and only those", () => {
      const ruled = [...motion().matchAll(/\[data-part=([a-z]+)\]/g)].map((m) => m[1]);
      expect(new Set(ruled)).toEqual(new Set(MARKED));
      expect(MARKED.length).toBeGreaterThanOrEqual(12);
    });

    test.each(MARKED)(
      "runs %s as a paused loop and, while its card is in, a run over it",
      (part) => {
        const body = partRule(part);
        const [, loop, rest] = /animation-name:\s*([a-z-]+)-loop, (none)/.exec(body)!;
        expect(rest).toBe("none");
        expect(body).toMatch(/animation-iteration-count:\s*infinite, \d+/);
        const started = [
          ...motion().matchAll(/\[data-motion=in\] \.drawing [^{]*\{([^}]*)\}/g),
        ].filter(([whole]) => new RegExp(`\\[data-part=${part}\\]`).test(whole));
        expect(started.map(([, d]) => d).join(" ")).toContain(
          `animation-name: ${loop}-loop, ${loop}`,
        );
      },
    );

    // The run is held under five seconds with every delay and ease (WCAG
    // 2.2.2 needs no pause for motion that stops by then), so no card needs
    // a pause button. The browser's own timing is e2e's.
    test.each(MARKED)("ends %s's run under five seconds, its last delay included", (part) => {
      const body = partRule(part);
      const period = seconds(/animation-duration:\s*([\d.]+s)/.exec(body)![1]!);
      const runs = Number(/animation-iteration-count:\s*infinite, (\d+)/.exec(body)![1]);
      const step = seconds(
        /animation-delay:\s*calc\(var\(--order, 0\) \* ([\d.]+s)\)/.exec(body)![1]!,
      );
      expect(step * lastOrder(part) + period * runs).toBeLessThan(5);
    });

    test("staggers by order, for every order the drawings use", () => {
      const used = [...svgs.matchAll(/data-order='(\d+)'/g)].map((m) => Number(m[1]));
      for (const order of new Set(used)) {
        if (order === 0) continue;
        expect(motion()).toContain(`.drawing [data-order="${order}"] { --order: ${order}; }`);
      }
    });

    test("holds the loop still, and lets the run play", () => {
      expect(rule(".drawing [data-part]", motion())).toMatch(
        /animation-play-state:\s*paused, running/,
      );
    });

    test("loops a card's drawing only under a pointer, and leaving holds every part where it is", () => {
      expect(rule(".step:hover [data-part]", pointer())).toMatch(/animation-play-state:\s*running/);
      expect(flat.match(/animation-play-state/g)).toHaveLength(2);
    });

    test("never moves under reduced motion: every animation sits in the gate", () => {
      const named = [...flat.matchAll(/animation-name:\s*process-/g)].length;
      const gated = [...motion().matchAll(/animation-name:\s*process-/g)].length;
      expect(named).toBeGreaterThan(0);
      expect(gated).toBe(named);
    });

    test("shares one set of keyframes between each loop and its run", () => {
      for (const [, name, body] of flat.matchAll(
        /@keyframes (process-[a-z]+) \{((?:[^{}]*\{[^}]*\})*) \}/g,
      )) {
        expect(flat).toContain(`@keyframes ${name}-loop {${body} }`);
      }
    });

    // Every set starts and ends at the drawing as drawn, so a run that ends,
    // and a loop let go of at its start, never jump.
    test("starts and ends every movement at rest", () => {
      for (const name of ["scan", "float", "lower", "badge", "beacon", "blink"]) {
        const body = new RegExp(`@keyframes process-${name} \\{([^@]*?) \\}(?= @| \\.|$)`).exec(
          flat,
        )![1]!;
        expect(body).not.toMatch(/(?:^|\s)(?:0%|from|100%|to)\s*\{/);
      }
      for (const name of ["ping", "current", "chase"]) {
        const body = new RegExp(`@keyframes process-${name} \\{(.*?)\\} \\}`).exec(flat)![1]!;
        expect(body).toMatch(/0%[^{]*\{ opacity: 0;/);
        expect(body).toMatch(/100%[^{]*\{ opacity: 0;/);
      }
    });

    test("runs each dashed line by exactly one dash and gap, so a step ends where it began", () => {
      expect(flat).toMatch(
        /@keyframes process-dash \{ to \{ stroke-dashoffset: var\(--process-dash\); \} \}/,
      );
      for (const part of ["march", "measure", "drop", "guide"]) {
        const patterns = new Set(
          [
            ...svgs.matchAll(
              new RegExp(`<[a-z]+ data-part='${part}'[^>]*stroke-dasharray='([^']+)'`, "g"),
            ),
          ].map((m) => m[1]!.split(" ").reduce((sum, n) => sum + Number(n), 0)),
        );
        expect(patterns.size).toBe(1);
        expect(rule(`.drawing [data-part=${part}]`, motion())).toContain(
          `--process-dash: ${[...patterns][0]}px`,
        );
      }
    });

    test("turns its parts about their own centres", () => {
      const parts = rule(".drawing [data-part]", motion());
      expect(parts).toMatch(/transform-box:\s*fill-box/);
      expect(parts).toMatch(/transform-origin:\s*center/);
    });
  });
});
