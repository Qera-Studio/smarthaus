import { compile } from "sass";
import { join } from "node:path";

/**
 * The hardware stylesheet's slide CTA, and the timer it no longer has, on the
 * compiled CSS: jsdom applies none of it.
 */

const css = compile(join(__dirname, "../Hardware.module.scss")).css;

function rule(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

describe("Hardware.module.scss", () => {
  test("the CTA sits 32px under the description", () => {
    expect(rule(".cta")).toMatch(/margin-block-start:\s*32px/);
  });

  test("centres the copy on the photo, with no auto margin opening a gap", () => {
    expect(rule(".title")).not.toMatch(/margin-block-start/);
    expect(rule(".copy")).toMatch(/flex-direction:\s*column/);
    expect(css).toMatch(/\.copy \{[^}]*justify-content: center/);
  });

  test("names each tab beside its icon, on one line", () => {
    expect(css).toMatch(/\.tab \{[^}]*inline-size: auto[^}]*white-space: nowrap/);
  });
});

// The timer and the pause button it needed were removed (Shivanshu,
// 2026-12-12): nothing advances the slide but the visitor.
describe("no timer", () => {
  test("sets no interval and draws no progress line", () => {
    expect(css).not.toMatch(/--hardware-interval|\.progress|hardware-progress/);
  });

  test("has no pause button, glyphs or play state to hold", () => {
    expect(css).not.toMatch(/\.pause|\.glyphPause|\.glyphPlay|aria-pressed/);
    expect(css).not.toMatch(/animation-play-state/);
  });

  test("no longer reads the Process stack, which holds nothing now", () => {
    expect(css).not.toMatch(/data-process-stack|data-snap/);
  });

  test("keeps the arrows' glass pills and the slides' push", () => {
    // .arrow has three rules (shared with .tab, its glass, its square), so
    // each is found by what it sets rather than by rule().
    expect(css).toMatch(/\.arrow \{[^}]*position: relative/);
    expect(css).toMatch(/\.arrow \{[^}]*inline-size: 48px/);
    expect(css).toMatch(/@keyframes hardware-from-below/);
    expect(css).toMatch(/@keyframes hardware-to-above/);
    expect(rule(".stage")).toMatch(/touch-action:\s*pan-y/);
  });
});
