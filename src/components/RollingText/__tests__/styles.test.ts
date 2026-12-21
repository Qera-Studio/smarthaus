import { compile } from "sass";
import { join } from "node:path";

/** The stagger, on the compiled CSS: jsdom applies no CSS Modules. */
const css = compile(join(__dirname, "../RollingText.module.scss")).css.replace(/\s+/g, " ");

describe("RollingText.module.scss", () => {
  // Every character's turn, as the browser would count it: its ones, and the
  // last tens rule that reaches it.
  test("gives every character up to 48 a turn of its own, the first at once", () => {
    const ones = [...css.matchAll(/\.char:nth-child\(10n ?\+ ?(\d+)\) \{ --ones: (\d+)/g)];
    const tens = [...css.matchAll(/\.char:nth-child\(n ?\+ ?(\d+)\) \{ --tens: (\d+)/g)];
    const turn = (place: number) =>
      Number(tens.filter(([, from]) => place >= Number(from)).at(-1)?.[2] ?? 0) * 10 +
      Number(ones.find(([, at]) => place % 10 === Number(at))?.[2] ?? 0) -
      1;
    for (let place = 1; place <= 48; place += 1) expect(turn(place)).toBe(place - 1);
  });

  test("reads the turn into the delay, by the stagger its place gives it", () => {
    expect(css).toMatch(
      /transition-delay: calc\(\(var\(--tens\) \* 10 \+ var\(--ones\) - 1\) \* var\(--roll-stagger, 0\.02s\)\)/,
    );
  });

  // ProcessCards and the hero count the same way, on elements that could hold
  // a roll: a tenth character with no zero of its own would take theirs.
  test("starts both counts at zero on the character, so neither is inherited", () => {
    expect(css).toMatch(/\.char \{[^}]*--ones: 0; --tens: 0;/);
  });
});
