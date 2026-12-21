import { compile } from "sass";
import { join } from "node:path";

/**
 * The hardware rows' stylesheet, on the compiled CSS: jsdom applies none of
 * it. What is measured in a browser is in e2e/hardware.spec.ts.
 */

const css = compile(join(__dirname, "../Hardware.module.scss")).css;

/** Everything inside the sheet's media queries from lg, and outside them. */
const LG = /@media \(min-width: 1024px\) \{([\s\S]*?)\n {2}\}/g;
const fromLg = [...css.matchAll(LG)].map((match) => match[1]).join("\n");
const anywhere = css.replace(LG, "");

/** Everything inside the sheet's no-preference block: motion a reader allows. */
const MOVING = /@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n {2}\}/;
const moving = css.match(MOVING)![1]!;
const still = anywhere.replace(MOVING, "");

function rule(selector: string, sheet = anywhere) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = sheet.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

describe("Hardware.module.scss", () => {
  describe("the list", () => {
    test("draws a line over each row and none under the last, as the design has it", () => {
      expect(rule(".row")).toMatch(/border-block-start:\s*1px solid var\(--color-border\)/);
      expect(css).not.toMatch(/border-block-end|last-child/);
    });

    test("starts level with the heading: the design's 16px step in is left out", () => {
      for (const selector of [".row", ".name", ".copy"]) {
        expect(rule(selector)).not.toMatch(/padding-inline|margin-inline|(^|\s)padding:/);
      }
    });

    test("takes the browser's triangle off, in both of its spellings", () => {
      expect(rule(".name")).toMatch(/list-style:\s*none/);
      expect(rule(".name::-webkit-details-marker")).toMatch(/display:\s*none/);
    });

    test("rings the row inside its own edge, where nothing clips it", () => {
      expect(rule(".name:focus-visible")).toMatch(/outline-offset:\s*-2px/);
    });

    test("fades a shut row's name, and never to the design's 40%, which read at 2.7:1", () => {
      const faded = Number(rule(".title").match(/opacity:\s*([\d.]+)/)![1]);
      expect(faded).toBeGreaterThanOrEqual(0.6);
      expect(faded).toBeLessThan(1);
      expect(css).toMatch(/\.row\[open\] \.title,\s*\.name:hover \.title \{\s*opacity:\s*1/);
    });

    test("sets an open name as a group's heading and a shut one as the smallest", () => {
      expect(rule(".title")).toMatch(/font-size:\s*var\(--heading-minor\)/);
      expect(css).toMatch(/\.row\[open\] \.title \{\s*font-size:\s*var\(--heading-group\)/);
    });
  });

  describe("one height for every row", () => {
    // Shivanshu, 2026-12-21: the rows take turns by themselves, and a row
    // opening with no input must move nothing outside the section (CLS).
    test("gives every row's words one height at every width, the button at their foot", () => {
      const copy = rule(".copy");
      const narrow = Number(copy.match(/min-block-size:\s*([\d.]+)rem/)![1]);
      const wide = Number(rule(".copy", fromLg).match(/min-block-size:\s*([\d.]+)rem/)![1]);
      expect(copy).toMatch(/justify-content:\s*space-between/);
      // Below lg the words have the column, so they run to more lines.
      expect(narrow).toBeGreaterThan(wide);
    });
  });

  describe("the picture", () => {
    test("sits in its row on a phone, in the design's shape", () => {
      const frame = rule(".frame");
      expect(frame).toMatch(/aspect-ratio:\s*693\s*\/\s*565/);
      expect(frame).not.toMatch(/position|inset/);
    });

    test("stands beside the list from lg, at its end, as tall as it is", () => {
      const frame = rule(".frame", fromLg);
      expect(frame).toMatch(/position:\s*absolute/);
      expect(frame).toMatch(/inset-block:\s*0/);
      expect(frame).toMatch(/inset-inline-end:\s*0/);
      expect(frame).toMatch(/aspect-ratio:\s*auto/);
      expect(rule(".rows")).toMatch(/position:\s*relative/);
    });

    test("and the list leaves it exactly its own width and a 64px gap", () => {
      const width = rule(".frame", fromLg).match(/inline-size:\s*([\d.]+%)/)![1];
      expect(rule(".rows", fromLg)).toContain(`padding-inline-end: calc(${width} + 64px)`);
    });

    test("fills its frame without distortion, and the frame clips it as it slides", () => {
      expect(rule(".image")).toMatch(/object-fit:\s*cover/);
      expect(rule(".frame")).toMatch(/overflow:\s*clip/);
    });

    // The rows above it must not become its containing block.
    test("is placed by the list: no row is positioned or moved", () => {
      for (const sheet of [anywhere, fromLg]) {
        for (const [, body] of sheet.matchAll(
          /\.row(?:\[open\])?(?:::details-content)? \{([^}]*)\}/g,
        )) {
          expect(body).not.toMatch(/position:|transform:|translate:|contain:|filter:/);
        }
      }
    });
  });

  describe("the change, on one clock", () => {
    const together = () => rule(".name,\n    .title,\n    .row::details-content", moving);
    const coming = () => rule("[data-from] .row[open] :is(.copy, .image)", moving);

    test("the open row's words fade where they stand, in 200ms, as it starts", () => {
      const going = rule(".row:not([open]) .copy", moving);
      expect(going).toMatch(/opacity:\s*0/);
      expect(going).toMatch(/animation-name:\s*hardware-fade/);
      expect(going).toMatch(/animation-duration:\s*0\.2s/);
      expect(going).toMatch(/animation-timing-function:\s*var\(--ease-in-out\)/);
      expect(going).not.toMatch(/delay|translate|transform/);
      expect(css).toMatch(/@keyframes hardware-fade \{\s*from \{\s*opacity:\s*1;\s*\}\s*\}/);
    });

    // Chromium cuts a transition that follows an animation held on the same
    // words, and WebKit draws some a frame at full as they end (2026-12-21).
    test("and are held at the end of that fade, never left to a transition", () => {
      const going = rule(".row:not([open]) .copy", moving);
      expect(going).toMatch(/animation-fill-mode:\s*both/);
      expect(going).not.toMatch(/transition/);
    });

    // Shivanshu, 2026-12-21: 1.5s in all, with nothing still before it.
    test("the names, the rows and the new picture and words move for 1.5s, on one curve, from the first moment", () => {
      const clock = (body: string) => ({
        duration: body.match(/-duration:\s*([^;]+);/)![1],
        curve: body.match(/-timing-function:\s*([^;]+);/)![1],
      });
      expect(clock(together()).duration).toBe("1.5s");
      expect(clock(coming())).toEqual(clock(together()));
      expect(moving).not.toMatch(/delay/);
    });

    test("is 90% of the way at 0.3s without a jump, and takes the other 1.2s over the rest", () => {
      const [x1, y1, x2, y2] = together()
        .match(/cubic-bezier\(([^)]+)\)/)![1]!
        .split(",")
        .map(Number) as [number, number, number, number];
      const along = (a: number, b: number, t: number) =>
        3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
      /** How far along the change is once `share` of its time has gone. */
      const done = (share: number) => {
        let [from, to] = [0, 1];
        for (let i = 0; i < 40; i += 1) {
          const t = (from + to) / 2;
          if (along(x1, x2, t) < share) from = t;
          else to = t;
        }
        return along(y1, y2, from);
      };
      expect(Math.abs(done(0.3 / 1.5) - 0.9)).toBeLessThan(0.02);
      // Frame by frame at 60 a second: no frame jumps, none goes back, none
      // passes the end, and the first one already moves.
      const frames = Array.from({ length: 91 }, (_, frame) => done(frame / 90));
      const steps = frames.slice(1).map((at, i) => at - frames[i]!);
      expect(Math.max(...steps)).toBeLessThan(0.08);
      expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-6);
      expect(steps[0]).toBeGreaterThan(0.02);
      expect(Math.max(...frames)).toBeLessThanOrEqual(1);
    });

    // WebKit drew the last frame of 31 changes in 120 back where the slide
    // began, a flash of the old picture; held at its end, none (2026-12-21).
    test("holds the new picture and words at their end, so no last frame jumps back", () => {
      expect(coming()).toMatch(/animation-fill-mode:\s*both/);
    });

    test("grows a name and darkens it, at every width", () => {
      expect(rule(".name,\n  .title")).toMatch(
        /transition-property:\s*padding, font-size, opacity/,
      );
    });

    test("folds and unfolds the rows on the same clock and curve, so two heights always add up", () => {
      expect(rule(".row::details-content", still)).toMatch(
        /transition-property:\s*block-size, visibility/,
      );
      expect(css).toMatch(/\.row \{\s*interpolate-size:\s*allow-keywords/);
    });

    // _reset.scss zeroes durations on every element and ::before and ::after,
    // never a delay, and never reaches ::details-content.
    test("moves only without reduced motion: no clock and no delay is set anywhere else", () => {
      expect(still).not.toMatch(/(transition|animation)-(duration|delay):\s*(0\.2|1\.5)s/);
      expect(still).not.toMatch(/animation-name:\s*hardware-(slide|in)\b/);
    });

    // WebKit drops content-visibility: hidden content at once, its height with
    // it, so the section shrank for a frame as a row shut. visibility is held to
    // the end of a transition by the browser itself.
    test("hides a shut row's words by visibility, held to the fold's end, never by content-visibility", () => {
      const fold = rule(".row::details-content", still);
      expect(fold).toMatch(/content-visibility:\s*visible/);
      expect(fold).toMatch(/visibility:\s*hidden/);
      expect(rule(".row[open]::details-content", still)).toMatch(/visibility:\s*visible/);
    });

    // A margin is lost while the fold's height moves unless the fold holds it.
    test("keeps the picture's margin inside the fold", () => {
      expect(rule(".row::details-content", still)).toMatch(/display:\s*flow-root/);
    });

    test("cuts the folding words top and bottom only: the button's ring stands outside it", () => {
      const fold = rule(".row::details-content", still);
      expect(fold).toMatch(/overflow-y:\s*clip/);
      expect(fold).not.toMatch(/overflow:|overflow-x/);
    });

    test("shuts a row HardwareRows marks data-snap at once, its name with it", () => {
      expect(css).toMatch(
        /\.row\[data-snap\] :is\(\.name, \.title\),\s*\.row\[data-snap\]::details-content \{\s*transition-property:\s*none/,
      );
    });
  });

  describe("the new picture", () => {
    test("slides only once a row has been opened, never on load", () => {
      expect(rule("[data-from] .row[open] .image", moving)).toMatch(
        /animation-name:\s*hardware-slide/,
      );
    });

    test("comes in from below, or from above when the row that opened is further up", () => {
      expect(css).toMatch(
        /@keyframes hardware-slide \{\s*from \{\s*translate:\s*0 var\(--slide, 100%\)/,
      );
      expect(rule(".rows[data-from=above]", moving)).toMatch(/--slide:\s*-100%/);
    });

    test("over the last one, which stays still until it is covered", () => {
      expect(rule(".row[open] .frame")).toMatch(/z-index:\s*1/);
      expect(css).not.toMatch(/hardware-out|\[data-from\] \.image/);
    });

    test("and the new words rise 16px into place as they fade in", () => {
      expect(rule("[data-from] .row[open] :is(.copy, .image)", moving)).toMatch(
        /animation-name:\s*hardware-in/,
      );
      expect(css).toMatch(
        /@keyframes hardware-in \{\s*from \{\s*opacity:\s*0;\s*translate:\s*0 16px/,
      );
    });
  });

  describe("the turns", () => {
    const line = rule("[data-timer] .row[open] .name::before");

    test("draw a line over the open row's rule, filling from the start edge", () => {
      expect(line).toMatch(/inset-block-start:\s*-1px/);
      expect(line).toMatch(/inset-inline:\s*0/);
      expect(line).toMatch(/transform-origin:\s*calc\(50% - 50% \* var\(--inline-sign\)\) center/);
      expect(css).toMatch(/@keyframes hardware-turn \{\s*from \{\s*scale:\s*0 1/);
    });

    test("every 4s, turn after turn, held until HardwareRows says it runs", () => {
      expect(line).toMatch(/animation-duration:\s*4s/);
      expect(line).toMatch(/animation-timing-function:\s*linear/);
      expect(line).toMatch(/animation-iteration-count:\s*infinite/);
      expect(line).toMatch(/animation-play-state:\s*paused/);
      expect(
        rule("[data-timer=running]:not(:has(:focus-visible)) .row[open] .name::before"),
      ).toMatch(/animation-play-state:\s*running/);
    });

    test("put the pause above the list at the column's end, out of the flow, 44px to a finger", () => {
      const pause = rule(".pause");
      expect(pause).toMatch(/position:\s*absolute/);
      expect(pause).toMatch(/inset-block-end:\s*calc\(100% \+ 4px\)/);
      expect(pause).toMatch(/inset-inline-end:\s*0/);
      expect(css).toMatch(
        /@media \(pointer: coarse\) \{\s*\.pause \{\s*inline-size:\s*var\(--size-touch-target\);\s*block-size:\s*var\(--size-touch-target\)/,
      );
    });
  });
});
