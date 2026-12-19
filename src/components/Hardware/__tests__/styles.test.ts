import { compile } from "sass";
import { join } from "node:path";

/**
 * The hardware stylesheet's slide CTA, its bar and its timer, on the compiled
 * CSS: jsdom applies none of it.
 */

const css = compile(join(__dirname, "../Hardware.module.scss")).css;

/** The rule the tabs, the arrows and the pause button share. */
const shared = () => css.match(/\.tab,\s*\.pause,\s*\.arrow \{([^}]*)\}/)![1]!;

function rule(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

describe("Hardware.module.scss", () => {
  test("the CTA sits 32px under the description on a phone", () => {
    expect(rule(".cta")).toMatch(/margin-block-start:\s*32px/);
  });

  test("from lg, starts the icon, title and description at the top and pins the CTA to the foot", () => {
    expect(rule(".title")).not.toMatch(/margin-block-start/);
    expect(rule(".copy")).toMatch(/flex-direction:\s*column/);
    expect(css).not.toMatch(/\.copy \{[^}]*justify-content/);
    expect(css).toMatch(/\.cta \{[^}]*margin-block-start: auto;[^}]*padding-block-start: 32px/);
  });

  test("names each tab beside its icon, on one line, as wide as its name", () => {
    expect(rule(".tab")).toMatch(/white-space:\s*nowrap/);
    expect(shared()).not.toMatch(/(^|[^-])inline-size/);
  });
});

// The timer is back (Shivanshu, 2026-12-14; removed 2026-12-12), at 5s, as a
// line under the current tab's icon and name, which alone shows its name.
describe("the timer", () => {
  test("each slide shows for 5s, and the line runs over that interval", () => {
    expect(rule(".hardware")).toMatch(/--hardware-interval:\s*5s/);
    expect(rule(".progress")).toMatch(/animation-duration:\s*var\(--hardware-interval\)/);
    expect(rule(".progress")).toMatch(/animation-timing-function:\s*linear/);
    expect(css).toMatch(/@keyframes hardware-progress/);
  });

  // A loop, so it is the carousel's resting state rather than an entrance:
  // e2e's axe check waits out animations that end on the clock (2026-12-18).
  test("loops, one fill a slide, and never holds a finished line", () => {
    expect(rule(".progress")).toMatch(/animation-iteration-count:\s*infinite/);
    expect(rule(".progress")).not.toMatch(/animation-fill-mode/);
  });

  test("is a straight line under the icon and name, filling from the start edge", () => {
    const line = rule(".progress");
    expect(line).toMatch(/position:\s*absolute/);
    expect(line).toMatch(/inset-inline:\s*12px/);
    expect(rule(".tab")).toMatch(/padding-inline:\s*12px/);
    expect(line).toMatch(/block-size:\s*2px/);
    expect(line).toMatch(/transform-origin:\s*calc\(50% - 50% \* var\(--inline-sign\)\) center/);
    expect(css).toMatch(/\.tab \{[^}]*position: relative/);
  });

  test("waits paused until the component says it may run", () => {
    expect(rule(".progress")).toMatch(/animation-play-state:\s*paused/);
    expect(css).toMatch(/\.progress\[data-running=true\] \{\s*animation-play-state: running/);
  });

  test("keyboard focus on a tab or a slide's link holds it, and the glyph reads play", () => {
    // Found 2026-10-28: the slide moved on under a focused link.
    const held = /\.stageRoot:has\(\.tabs :focus-visible, \.stage :focus-visible\)/.source;
    expect(css).toMatch(
      new RegExp(`${held} \\.progress\\s*\\{\\s*animation-play-state:\\s*paused`),
    );
    expect(css).toMatch(new RegExp(`${held} \\.glyphPause`));
    expect(css).toMatch(new RegExp(`${held} \\.glyphPlay`));
  });

  test("no longer reads the Process stack, which holds nothing now", () => {
    expect(css).not.toMatch(/data-process-stack|data-snap/);
  });
});

describe("the bar", () => {
  test("runs across the stage, the tabs at its start and the buttons at its end", () => {
    expect(rule(".bar")).not.toMatch(/justify-self/);
    expect(rule(".tabPill")).toMatch(/margin-inline-end:\s*auto/);
  });

  test("shows every tab's name beside its icon", () => {
    expect(css).not.toMatch(/tabName|--hardware-name/);
    expect(rule(".tab")).toMatch(/gap:\s*8px/);
  });

  // Half their size (Shivanshu, 2026-12-19): 32px to a mouse, and 44px to a
  // finger, since nothing can reach past a tab in its scrolling strip.
  test("draws the tabs and the buttons 32px tall, 44px on a touch screen", () => {
    expect(shared()).toMatch(/block-size:\s*32px/);
    expect(css).toMatch(
      /@media \(pointer: coarse\) \{\s*\.tab,\s*\.pause,\s*\.arrow \{\s*block-size: var\(--size-touch-target\)/,
    );
  });

  // Floating on the page (Shivanshu, 2026-12-19; glass pills from 2026-10-04):
  // square, with no ground, no shadow and a transparent edge, which forced
  // colours draw.
  test("floats the arrows and the pause button as bare squares", () => {
    const bare = css.match(/\}\s*\.pause,\s*\.arrow \{([^}]*)\}/)![1]!;
    expect(bare).toMatch(/inline-size:\s*32px/);
    expect(bare).toMatch(
      /border-style:\s*solid;\s*border-width:\s*1px;\s*border-color:\s*transparent/,
    );
    expect(bare).not.toMatch(/background|box-shadow|backdrop-filter|isolation/);
    expect(css).toMatch(
      /@media \(pointer: coarse\) \{\s*\.pause,\s*\.arrow \{\s*inline-size: var\(--size-touch-target\)/,
    );
    // The glyph at 60% at rest, 4.8:1 on the canvas, where 45% was 3.0:1.
    expect(css).toMatch(/\.pause svg,\s*\.arrow svg \{[^}]*opacity: 0\.6/);
  });

  test("keeps the slides' push", () => {
    expect(css).toMatch(/@keyframes hardware-from-below/);
    expect(css).toMatch(/@keyframes hardware-to-above/);
    expect(rule(".stage")).toMatch(/touch-action:\s*pan-y/);
  });
});
