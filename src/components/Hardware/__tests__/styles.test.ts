import { compile } from "sass";
import { join } from "node:path";

/**
 * The hardware stylesheet's slide CTA, its bar and its timer, on the compiled
 * CSS: jsdom applies none of it.
 */

const css = compile(join(__dirname, "../Hardware.module.scss")).css;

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

  test("names each tab beside its icon, on one line", () => {
    expect(css).toMatch(/\.tab \{[^}]*inline-size: auto[^}]*white-space: nowrap/);
  });
});

// The timer is back (Shivanshu, 2026-12-14; removed 2026-12-12), at 5s, as a
// line under the current tab; the arrows are gone.
describe("the timer", () => {
  test("each slide shows for 5s, and the line runs over that interval", () => {
    expect(rule(".hardware")).toMatch(/--hardware-interval:\s*5s/);
    expect(rule(".progress")).toMatch(/animation-duration:\s*var\(--hardware-interval\)/);
    expect(rule(".progress")).toMatch(/animation-timing-function:\s*linear/);
    expect(css).toMatch(/@keyframes hardware-progress/);
  });

  test("is a straight line along the tab's foot, filling from the start edge", () => {
    const line = rule(".progress");
    expect(line).toMatch(/position:\s*absolute/);
    expect(line).toMatch(/inset-block-end:\s*0/);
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
    expect(css).toMatch(
      /\.stageRoot:has\(\.tabs :focus-visible, \.stage :focus-visible\) \.progress\s*\{\s*animation-play-state:\s*paused/,
    );
    expect(css).toMatch(
      /\.stageRoot:has\(\.tabs :focus-visible, \.stage :focus-visible\) \.glyphPause/,
    );
    expect(css).toMatch(
      /\.stageRoot:has\(\.tabs :focus-visible, \.stage :focus-visible\) \.glyphPlay/,
    );
  });

  test("no longer reads the Process stack, which holds nothing now", () => {
    expect(css).not.toMatch(/data-process-stack|data-snap/);
  });
});

describe("the bar", () => {
  test("runs the slides' full width, the tabs sitting on them with no gap", () => {
    expect(rule(".stageRoot")).not.toMatch(/gap/);
    expect(rule(".bar")).not.toMatch(/justify-self/);
    expect(rule(".tabPill")).toMatch(/flex:\s*1 1 0/);
    expect(css).toMatch(/\.tab \{[^}]*flex: 1 0 auto/);
  });

  test("has no arrows, and the pause button is a square glass pill", () => {
    expect(css).not.toMatch(/\.arrow/);
    expect(css).toMatch(/\.pause \{[^}]*position: relative/);
    expect(css).toMatch(/\.pause \{[^}]*inline-size: 48px/);
  });

  test("keeps the slides' push", () => {
    expect(css).toMatch(/@keyframes hardware-from-below/);
    expect(css).toMatch(/@keyframes hardware-to-above/);
    expect(rule(".stage")).toMatch(/touch-action:\s*pan-y/);
  });
});
