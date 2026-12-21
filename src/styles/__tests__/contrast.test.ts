/**
 * @jest-environment node
 */

// Contrast, computed from the palette itself (src/styles/_variables.scss), for
// every pairing the site relies on. Accessibility System §4: 4.5:1 for text,
// 3:1 for large text and for the parts of a control that identify it (WCAG
// 1.4.3, 1.4.11). A token change that breaks one fails here, before a browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The palette is in _variables.scss, the custom properties in _tokens.scss.
const scss = ["_variables", "_tokens"]
  .map((name) => readFileSync(join(process.cwd(), `src/styles/${name}.scss`), "utf8"))
  .join("\n");
const brown = Object.fromEntries(
  [...scss.matchAll(/^\$brown-(\d+): (#[0-9a-f]{6});/gim)].map((m) => [m[1]!, m[2]!]),
);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function ratio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A colour at `a` over another, as browsers blend it: in sRGB, channel by channel. */
const mix = (top: string, under: string, a: number) =>
  `#${[1, 3, 5]
    .map(
      (i) => a * parseInt(top.slice(i, i + 2), 16) + (1 - a) * parseInt(under.slice(i, i + 2), 16),
    )
    .map((c) => Math.round(c).toString(16).padStart(2, "0"))
    .join("")}`;

const about = readFileSync(join(process.cwd(), "src/components/About/About.module.scss"), "utf8");

/** The palette step a custom property is set to, e.g. --color-border-input. */
function token(name: string, source = scss): string {
  const match = source.match(new RegExp(`${name}:\\s*#\\{\\$brown-(\\d+)\\}`));
  if (!match) throw new Error(`${name} is not a brown step`);
  return brown[match[1]!]!;
}

describe("the palette", () => {
  it("reads all eleven brown steps", () => {
    expect(Object.keys(brown).sort((a, b) => Number(a) - Number(b))).toEqual([
      "50",
      "100",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "950",
    ]);
  });

  it("computes WCAG ratios correctly: black on white is 21:1", () => {
    expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(ratio("#777777", "#777777")).toBeCloseTo(1, 5);
  });
});

describe("text on the canvas (4.5:1)", () => {
  const canvas = token("--color-bg-canvas");
  it.each(["--color-text-primary", "--color-text-secondary"])("%s", (name) => {
    expect(ratio(token(name), canvas)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the figures' line while it fills (3:1, large text)", () => {
  // Each character waits faint and fills to full as the line rises
  // (Stats.module.scss). Faint was held to the large text minimum, which its
  // size, 32px at every width, qualifies for (Shivanshu, 2026-12-13), until he
  // set it at 30% on 2026-12-14, under it by an accepted risk
  // (docs/launch-gate/accepted-risks.md, checklist row 106).
  const stats = readFileSync(join(process.cwd(), "src/components/Stats/Stats.module.scss"), "utf8");
  const faint = Number(stats.match(/opacity: clamp\(\s*([\d.]+),/)?.[1]);
  const over = (alpha: number) => {
    const [ink, ground] = [token("--color-text-primary"), token("--color-bg-canvas")];
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    const mixed = [1, 3, 5].map((i) =>
      Math.round(alpha * channel(ink, i) + (1 - alpha) * channel(ground, i)),
    );
    return ratio(`#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`, ground);
  };

  it("is large text at every width: 32px, set once", () => {
    const line = stats.match(/\.statement \{[^}]*\}/)?.[0];
    expect(line).toMatch(/font-size: \$font-size-2xl;/);
    expect(line?.match(/font-size:/g)).toHaveLength(1);
    expect(scss).toMatch(/^\$font-size-2xl: 2rem;/m);
  });

  it("is 30% at its faintest, 1.97:1, under 3:1 by the accepted risk", () => {
    expect(faint).toBe(0.3);
    expect(over(faint)).toBeCloseTo(1.97, 2);
    expect(over(faint)).toBeLessThan(3);
  });

  it("would clear 3:1 from 46%, the lowest that passes", () => {
    expect(over(0.46)).toBeGreaterThanOrEqual(3);
    expect(over(0.45)).toBeLessThan(3);
  });

  it("failed at the 25% first asked for, 1.7:1", () => {
    expect(over(0.25)).toBeLessThan(3);
  });
});

describe("control edges and focus (3:1, WCAG 1.4.11)", () => {
  const canvas = token("--color-bg-canvas");

  it("a form field's edge on the canvas", () => {
    expect(ratio(token("--color-border-input"), canvas)).toBeGreaterThanOrEqual(3);
  });

  it("was failing with the old border, which is why the input token exists", () => {
    expect(ratio(token("--color-border"), canvas)).toBeLessThan(3);
  });

  it("the focus ring on the canvas", () => {
    expect(ratio(token("--color-border-focus"), canvas)).toBeGreaterThanOrEqual(3);
  });

  const globals = readFileSync(join(process.cwd(), "src/styles/globals.scss"), "utf8");
  const darkBlock = globals.slice(globals.indexOf('[data-ground="dark"] {'));
  const darkFocus = token("--color-border-focus", darkBlock);

  it.each(["950", "900", "800"])("the dark-ground focus ring on brown-%s", (step) => {
    expect(ratio(darkFocus, brown[step]!)).toBeGreaterThanOrEqual(3);
  });

  it("needed its own colour: the light-ground ring fails on brown-900", () => {
    expect(ratio(token("--color-border-focus"), brown["900"]!)).toBeLessThan(3);
  });
});

describe("the light glass, dark ink over a photograph (4.5:1)", () => {
  // The hero cards' tag. Its worst backdrop is black, where the tint alone is
  // the ground.
  // Browsers blend in sRGB, channel by channel, not in linear light.
  const [, step, alpha] = scss.match(/--glass-light: #\{rgba\(\$brown-(\d+), ([\d.]+)\)\};/) ?? [];
  const overBlack = (hex: string, a: number) =>
    `#${[1, 3, 5]
      .map((i) => Math.round(a * parseInt(hex.slice(i, i + 2), 16)))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")}`;

  it("is linen, brown-100, at 65%", () => {
    expect([step, Number(alpha)]).toEqual(["100", 0.65]);
  });

  it("holds brown-900 at 6.5:1 over black", () => {
    const ratioOverBlack = ratio(token("--color-text-primary"), overBlack(brown["100"]!, 0.65));
    expect(ratioOverBlack).toBeGreaterThanOrEqual(4.5);
    expect(ratioOverBlack).toBeCloseTo(6.49, 1);
  });

  it("replaced the brown glass at 55%, 2.9:1 there", () => {
    expect(ratio(token("--color-text-primary"), overBlack(brown["300"]!, 0.55))).toBeLessThan(3);
  });
});

describe("the dark glass, light ink over whatever passes under the bar (4.5:1)", () => {
  // The bar over dark ground or a photograph (checklist 71, 2026-12-20):
  // brown-800 over the brown glass, both see-through, over anything at all.
  // Browsers blend in sRGB, channel by channel, not in linear light.
  const [, step, alpha] = scss.match(/--glass-dark: #\{rgba\(\$brown-(\d+), ([\d.]+)\)\};/) ?? [];
  const tint = scss
    .match(/--glass-tint: (\d+) (\d+) (\d+);/)!
    .slice(1)
    .map(Number);
  const tintAlpha = Number(scss.match(/--glass-alpha: ([\d.]+);/)![1]);
  /** The pane as drawn over a grey of this level, 0 to 255. */
  const pane = (under: number) =>
    `#${tint
      .map((channel, i) => {
        const glass = tintAlpha * channel + (1 - tintAlpha) * under;
        const dark = parseInt(brown[step!]!.slice(1 + i * 2, 3 + i * 2), 16);
        return Math.round(Number(alpha) * dark + (1 - Number(alpha)) * glass);
      })
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")}`;

  it("is brown-800 at 70%", () => {
    expect([step, Number(alpha)]).toEqual(["800", 0.7]);
  });

  it("holds the light ink over white, the worst a page can put under it", () => {
    const light = token("--color-text-inverse");
    expect(light).toBe(brown["100"]);
    expect(ratio(light, pane(255))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(light, pane(255))).toBeCloseTo(5.2, 1);
    expect(ratio(light, pane(0))).toBeGreaterThan(11);
    for (let under = 0; under <= 255; under += 5) {
      expect(ratio(light, pane(under))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("the How we work cards' text on their tint (4.5:1)", () => {
  // 14px in the title's own ink at 80% (Shivanshu, 2026-12-21), on brown-200 at
  // half strength over the canvas.
  const rule = (name: string) => {
    const from = about.indexOf(`  .${name} {`);
    return about.slice(from, about.indexOf("\n  }", from));
  };
  const [, step, alpha] =
    rule("approachCard").match(/background-color: rgba\(\$brown-(\d+), ([\d.]+)\);/) ?? [];
  const faded = Number(rule("approachBody").match(/\n {4}opacity: ([\d.]+);/)?.[1]);
  const ink = token("--color-text-primary");
  const tint = mix(brown[step!]!, token("--color-bg-canvas"), Number(alpha));

  it("sets the text in the ink the title has, and only fades it", () => {
    expect([step, Number(alpha), faded]).toEqual(["200", 0.5, 0.8]);
    for (const name of ["approachCard", "approachStep", "approachBody"])
      expect(rule(name)).not.toMatch(/\n {4}color:/);
  });

  it("holds the text at 8.5:1, and the title above it", () => {
    const text = ratio(mix(ink, tint, faded), tint);
    expect(text).toBeGreaterThanOrEqual(4.5);
    expect(text).toBeCloseTo(8.47, 1);
    expect(ratio(ink, tint)).toBeGreaterThan(text);
  });
});

describe("the mission and the vision over their photograph (4.5:1)", () => {
  // Pinned to the foot of the picture since 2026-12-19, so the veil alone
  // stands between the words and whatever the picture holds there, and the
  // picture moves under them. Held over white, the worst any picture can be, so
  // a new one in the Studio never needs measuring.
  const alphaOf = (pattern: RegExp) => Number(about.match(pattern)?.[1]);
  const veil = alphaOf(/&::after \{[^}]*background-color: rgba\(\$brown-900, ([\d.]+)\);/);
  const body = alphaOf(/\.dark \.body \{\s*color: rgba\(\$brown-100, ([\d.]+)\);/);
  const worst = (a: number) => mix(brown["900"]!, "#ffffff", a);

  it("veils the picture in brown-900 at 70%", () => {
    expect(veil).toBe(0.7);
  });

  it("holds the headings and the leads, brown-100, over a white picture", () => {
    expect(ratio(brown["100"]!, worst(veil))).toBeGreaterThanOrEqual(4.5);
  });

  it("holds the paragraphs at their 85% there too", () => {
    expect(body).toBe(0.85);
    expect(ratio(mix(brown["100"]!, worst(veil), body), worst(veil))).toBeGreaterThanOrEqual(4.5);
  });

  it("is why they are not at the 70% they had on a solid ground", () => {
    expect(ratio(mix(brown["100"]!, worst(veil), 0.7), worst(veil))).toBeLessThan(4.5);
  });
});

describe("the footer's chips, socials and assistants alike (3:1, WCAG 1.4.11)", () => {
  // One ink for each mark and its square edge, the headings' (Shivanshu,
  // 2026-12-12, after brown-600 and brown-200 the same day; the socials too
  // since 2026-12-13): the mark is all that says where a link goes, and the
  // edge all that shows where to press, so both are held to 3:1 on the
  // footer's ground, and the mark to 3:1 on the filled square a pointer or
  // focus gives it.
  const footer = readFileSync(
    join(process.cwd(), "src/components/Footer/Footer.module.scss"),
    "utf8",
  );
  const chip = footer.slice(footer.indexOf("  .chip {"));
  const rest = chip.slice(0, chip.indexOf("&:hover"));
  const lit = chip.slice(chip.indexOf("&:hover"), chip.indexOf("}", chip.indexOf("&:hover")));
  const ink = token("--footer-ink", footer);
  const ground = token("--color-bg-inverse-strong");

  it("draws mark and edge in the headings' ink, brown-100, as asked", () => {
    expect(rest).toMatch(/\bcolor: var\(--footer-ink\);/);
    expect(rest).toMatch(/border-color: var\(--footer-ink\);/);
    expect(ink).toBe(brown["100"]);
  });

  it("clears 3:1 on the footer's ground, at 16.6:1", () => {
    expect(ratio(ink, ground)).toBeGreaterThanOrEqual(3);
    expect(ratio(ink, ground)).toBeCloseTo(16.56, 2);
  });

  it("fills the square in that ink under a pointer or focus, the mark in the ground's colour, at the same 16.6:1", () => {
    expect(lit).toMatch(/background-color: var\(--footer-ink\);/);
    expect(lit).toMatch(/\bcolor: var\(--color-bg-inverse-strong\);/);
  });
});

describe("the solution pages' features on the black (4.5:1)", () => {
  // Shivanshu, 2026-12-19: the features join the Works With band's black, and
  // the box that asks for a visit stands apart on brown-800. Every pair a
  // visitor reads, from the palette.
  const solution = readFileSync(
    join(process.cwd(), "src/components/Solution/Solution.module.scss"),
    "utf8",
  );
  const step = (name: string) => brown[/var\(--brown-(\d+)\)/.exec(name)![1]!]!;
  const declared = (selector: string, property: string) => {
    const block = solution.slice(solution.lastIndexOf(`${selector} {`));
    return new RegExp(`\\n\\s*${property}: (var\\(--brown-\\d+\\));`).exec(
      block.slice(0, block.indexOf("}")),
    )![1]!;
  };

  it("a feature's words and icon, linen on the black, at 16.6:1", () => {
    expect(declared("\n  .feature", "background-color")).toBe("var(--brown-950)");
    expect(token("--color-text-inverse")).toBe(brown["100"]);
    expect(
      ratio(brown["100"]!, step(declared("\n  .feature", "background-color"))),
    ).toBeGreaterThan(16.5);
  });

  it("the standfirst on the black, at 12.1:1", () => {
    expect(ratio(step(declared("    .standfirst", "color")), brown["950"]!)).toBeGreaterThan(12);
  });

  // Shivanshu, 2026-12-21: brown-900, after brown-800 from 2026-12-19.
  it("the box that asks for a visit: its words on brown-900, at 15.6:1", () => {
    const ground = step(declared("  .slab", "background-color"));
    expect(ground).toBe(brown["900"]);
    expect(ratio(step(declared("  .slab", "color")), ground)).toBeGreaterThan(15.5);
  });

  it("the box's buttons: the linen one's words, and the outline in the box's own ink", () => {
    // Button.module.scss: inverse is linen (--color-bg-surface) under the
    // primary text; outline takes the box's brown-100 for its line and words.
    const button = token("--color-bg-surface");
    expect(ratio(token("--color-text-primary"), button)).toBeGreaterThan(4.5);
    // The linen button against the box, as a component (1.4.11).
    expect(ratio(button, brown["900"]!)).toBeGreaterThan(3);
    expect(ratio(brown["100"]!, brown["900"]!)).toBeGreaterThan(4.5);
  });

  it("is lighter than the black, if only just: brown-900 on brown-950", () => {
    expect(luminance(brown["900"]!)).toBeGreaterThan(luminance(brown["950"]!));
  });

  // Shivanshu, 2026-12-21: the line under a feature's title at 70%, and the
  // feature turned over under a pointer.
  const over = (ink: string, ground: string, alpha: number) => {
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [a, b] = [rgb(ink), rgb(ground)];
    return `#${a
      .map((v, i) =>
        Math.round(v * alpha + b[i]! * (1 - alpha))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  };
  const opacity = Number(/\.featureText \{[^}]*opacity: ([\d.]+);/.exec(solution)![1]);

  it("a feature's line at 70% on the black, at 8.2:1", () => {
    expect(opacity).toBe(0.7);
    expect(ratio(over(brown["100"]!, brown["950"]!, opacity), brown["950"]!)).toBeGreaterThan(8);
  });

  it("a feature turned over: its title the black on linen at 16.6:1, its line at 70%, 7.1:1", () => {
    const hover = solution.slice(solution.indexOf(".feature:hover {"));
    const ground = step(/background-color: (var\(--brown-\d+\));/.exec(hover)![1]!);
    const ink = step(/\n\s*color: (var\(--brown-\d+\));/.exec(hover)![1]!);
    expect([ground, ink]).toEqual([brown["100"], brown["950"]]);
    expect(ratio(ink, ground)).toBeGreaterThan(16.5);
    expect(ratio(over(ink, ground, opacity), ground)).toBeGreaterThan(7);
  });
});

describe("the Works With pause button at 70% (3:1 for its glyph)", () => {
  // Shivanshu, 2026-12-21: no border, 70% at rest. The glyph is the button's
  // only mark, so it is held to 1.4.11's 3:1 on the card.
  const works = readFileSync(
    join(process.cwd(), "src/components/WorksWith/WorksWith.module.scss"),
    "utf8",
  );
  const pause = works.slice(works.indexOf("  .pause {"));
  const alpha = Number(/opacity: ([\d.]+);/.exec(pause)![1]);

  it("draws its glyph in the light ink at 70% on the card's brown-900, at 8.0:1", () => {
    expect(alpha).toBe(0.7);
    expect(
      /\n\s*color: var\(--color-text-inverse\);/.test(pause.slice(0, pause.indexOf("}"))),
    ).toBe(true);
    expect(token("--color-bg-inverse")).toBe(brown["900"]);
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [ink, card] = [rgb(brown["100"]!), rgb(brown["900"]!)];
    const glyph = `#${ink
      .map((v, i) =>
        Math.round(v * alpha + card[i]! * (1 - alpha))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
    expect(ratio(glyph, brown["900"]!)).toBeGreaterThan(7.9);
  });
});
