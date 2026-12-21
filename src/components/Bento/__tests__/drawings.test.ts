import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { gzipSync } from "zlib";

/**
 * The two drawings that animate themselves, read as files: what moves in them,
 * that it can always be stopped, and that they are drawings and nothing else.
 * The villa's timing is the recording Shivanshu sent (2026-12-21), measured
 * frame by frame: its walls within 1px of it, its roof within 2px.
 */

const read = (name: string) => readFileSync(join(process.cwd(), "public/bento", name), "utf8");
const parse = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml");

type Rules = {
  style: CSSStyleRule[];
  keyframes: Map<string, Map<string, CSSStyleDeclaration>>;
  reduced: CSSStyleRule[];
};

/** A file's own stylesheet: its rules, its keyframes by stop, and its reduced-motion rules. */
function rulesOf(drawing: Document): Rules {
  const sheet = document.createElement("style");
  sheet.textContent = drawing.querySelector("style")!.textContent;
  document.head.append(sheet);
  const rules = [...sheet.sheet!.cssRules];
  sheet.remove();
  const media = rules.filter((rule) => rule instanceof CSSMediaRule);
  expect(media.map((rule) => rule.media.mediaText)).toEqual(["(prefers-reduced-motion:reduce)"]);
  return {
    style: rules.filter((rule) => rule instanceof CSSStyleRule),
    keyframes: new Map(
      rules
        .filter((rule) => "name" in rule)
        .map((rule) => {
          const { name, cssRules } = rule as CSSKeyframesRule;
          const stops = ([...cssRules] as CSSKeyframeRule[]).flatMap((frame) =>
            frame.keyText.split(",").map((key) => [key.trim(), frame.style] as const),
          );
          return [name, new Map(stops)];
        }),
    ),
    reduced: media.flatMap((rule) => [...rule.cssRules] as CSSStyleRule[]),
  };
}

/** Every element a set of rules names. */
const named = (drawing: Document, rules: CSSStyleRule[]) =>
  new Set(rules.flatMap((rule) => [...drawing.querySelectorAll(rule.selectorText)]));

const points = (shape: Element) =>
  shape
    .getAttribute("points")!
    .split(" ")
    .map((pair) => pair.split(",").map(Number) as [number, number]);

const FILES = ["privacy", "encrypted-link"];

describe.each(FILES)("%s.svg", (file) => {
  const loop = read(`${file}.svg`);
  const drawing = parse(loop);
  const rules = rulesOf(drawing);
  const moving = named(
    drawing,
    rules.style.filter((rule) => rule.style.getPropertyValue("animation")),
  );

  it("is one well-formed drawing, with a size to keep its place on the page", () => {
    expect(drawing.querySelector("parsererror")).toBeNull();
    const [x, y, width, height] = drawing.documentElement.getAttribute("viewBox")!.split(" ");
    expect([x, y]).toEqual(["0", "0"]);
    expect(drawing.documentElement.getAttribute("width")).toBe(width);
    expect(drawing.documentElement.getAttribute("height")).toBe(height);
  });

  it("runs no script and asks for nothing outside itself", () => {
    expect(drawing.querySelectorAll("script, foreignObject, image, use, a, metadata")).toHaveLength(
      0,
    );
    const attributes = [...drawing.querySelectorAll("*")].flatMap((node) => [...node.attributes]);
    expect(attributes.filter(({ name }) => /^on|href$/i.test(name))).toEqual([]);
    // The one address is the SVG namespace, which nothing fetches.
    expect(loop.match(/\b\w+:\/\/[^"'\s)]+/g)).toEqual(["http://www.w3.org/2000/svg"]);
    for (const [, target] of loop.matchAll(/url\(([^)]*)\)/g)) expect(target).toMatch(/^#[\w-]+$/);
    expect(loop).not.toMatch(/@import|@font-face|<!ENTITY|javascript:/i);
  });

  it("draws every pattern and clip it names", () => {
    const names = [...loop.matchAll(/url\(#([\w-]+)\)/g)].map(([, name]) => name!);
    for (const name of names) expect(drawing.getElementById(name)).not.toBeNull();
  });

  it("moves by transform and opacity alone", () => {
    expect(rules.keyframes.size).toBeGreaterThan(0);
    for (const stops of rules.keyframes.values())
      for (const style of stops.values())
        for (const property of Array.from(style))
          expect(["transform", "opacity"]).toContain(property);
    expect(drawing.querySelectorAll("animate, animateTransform, animateMotion, set")).toHaveLength(
      0,
    );
    expect(loop).not.toMatch(/transition/);
  });

  it("holds everything that moves still under reduced motion", () => {
    expect(moving.size).toBeGreaterThan(0);
    expect(named(drawing, rules.reduced)).toEqual(moving);
    for (const rule of rules.reduced) {
      expect(rule.style.getPropertyValue("animation")).toBe("none");
      expect(rule.style).toHaveLength(1);
    }
    // Its last word: a rule after it could start the loop again.
    expect(loop).toMatch(
      /@media \(prefers-reduced-motion:reduce\)\{[^}]*\{animation:none\}\}\s*<\/style>/,
    );
  });

  it("has a still that is the same drawing without its styles", () => {
    expect(existsSync(join(process.cwd(), "public/bento", `${file}-still.svg`))).toBe(true);
    expect(read(`${file}-still.svg`)).toBe(loop.replace(/<style>[\s\S]*?<\/style>\n?/, ""));
    expect(parse(read(`${file}-still.svg`)).querySelector("style")).toBeNull();
  });

  it("stays small, gzipped as it is served", () => {
    const KB = 1024;
    expect(gzipSync(loop).length).toBeLessThan((file === "privacy" ? 15 : 6) * KB);
  });
});

describe("the villa", () => {
  const drawing = parse(read("privacy.svg"));
  const { style, keyframes } = rulesOf(drawing);
  const parts = [...drawing.querySelectorAll("g[clip-path] > g")];
  const property = (part: Element, name: string) =>
    style
      .filter((rule) => part.matches(rule.selectorText))
      .map((rule) => rule.style.getPropertyValue(name))
      .filter(Boolean);
  /** How far a part stands off its shut place in the still. */
  const open = (part: Element) =>
    part
      .getAttribute("transform")!
      .match(/^translate\((-?[\d.]+) (-?[\d.]+)\)$/)!
      .slice(1)
      .map(Number) as [number, number];

  it("has six moving parts, two pairs of walls and four roof panels, each with its own rule", () => {
    expect(parts.map((part) => part.getAttribute("class"))).toEqual([
      "wall back",
      "wall front",
      "roof ne",
      "roof nw",
      "roof sw",
      "roof se",
    ]);
    for (const part of parts) expect(property(part, "--open")).toHaveLength(1);
  });

  it("starts each part where the still leaves it, so the loop takes over unseen", () => {
    for (const part of parts) {
      const [x, y] = open(part);
      expect(property(part, "--open")).toEqual([`translate(${x}px,${y}px)`]);
    }
  });

  it("runs both walls and roof on one ten second loop and one easing", () => {
    for (const part of parts) {
      expect(property(part, "animation")).toEqual(["wall 10s cubic-bezier(.65,0,.35,1) infinite"]);
      expect(property(part, "animation-name")).toEqual(part.matches(".roof") ? ["roof"] : []);
    }
    // The roof's own name comes after the shorthand that would reset it.
    expect(style.findIndex((rule) => rule.style.getPropertyValue("animation-name"))).toBe(1);
  });

  it("opens and shuts at the recording's moments", () => {
    const at = (name: string) =>
      Object.fromEntries(
        [...keyframes.get(name)!].map(([stop, frame]) => [
          stop,
          frame.getPropertyValue("transform") === "var(--open)" ? "open" : "shut",
        ]),
      );
    expect(at("wall")).toEqual({
      "0%": "open",
      "28%": "shut",
      "78%": "shut",
      "90%": "open",
      to: "open",
    });
    expect(at("roof")).toEqual({
      "0%": "open",
      "28%": "open",
      "50%": "shut",
      "66%": "shut",
      "78%": "open",
      to: "open",
    });
  });

  it("ends every loop where it began, so its turn shows no jump", () => {
    for (const stops of keyframes.values())
      expect(stops.get("to")!.cssText).toBe(stops.get("0%")!.cssText);
  });

  it("never moves the roof while a wall is moving", () => {
    const moves = (name: string) => {
      const stops = [...keyframes.get(name)!]
        .map(([stop, frame]) => [stop === "to" ? 100 : parseFloat(stop), frame.cssText] as const)
        .sort(([a], [b]) => a - b);
      return stops
        .slice(1)
        .flatMap(([end, to], i) => (stops[i]![1] === to ? [] : [[stops[i]![0], end] as const]));
    };
    expect(moves("wall")).toEqual([
      [0, 28],
      [78, 90],
    ]);
    for (const [from, to] of moves("roof")) {
      expect(from).toBeGreaterThanOrEqual(28);
      expect(to).toBeLessThanOrEqual(78);
    }
  });

  it("keeps both walls together, down to the recording's low kerb and no further", () => {
    const [back, front] = parts.map(open);
    expect(back).toEqual(front);
    expect(back![0]).toBe(0);
    // The walls are 135 tall: 9 stay in sight.
    expect(135 - back![1]).toBe(9);
  });

  it("slides each panel clear of the opening, along its own axis of the drawing", () => {
    // The opening is a diamond: its corners, and the edge each panel leaves by.
    const N = [236, 38.4] as const;
    const E = [444.89, 159] as const;
    const S = [243.79, 275.1] as const;
    const W = [34.91, 154.5] as const;
    const edges = { ne: [N, E], nw: [W, N], sw: [S, W], se: [E, S] } as const;
    for (const part of parts.slice(2)) {
      const [dx, dy] = open(part);
      expect(Math.abs(dy / dx)).toBeCloseTo(Math.tan(Math.PI / 6), 2);
      const [[ax, ay], [bx, by]] = edges[part.classList[1] as keyof typeof edges];
      const past = (x: number, y: number) =>
        ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay);
      for (const shape of part.querySelectorAll("polygon"))
        for (const [x, y] of points(shape)) {
          // In the opening when shut, or on its rim; a stroke's width outside it when open.
          expect(past(x, y)).toBeLessThan(3);
          expect(past(x + dx, y + dy)).toBeGreaterThan(0.6);
        }
    }
  });

  it("meets in the middle when shut", () => {
    for (const part of parts.slice(2)) {
      const corners = [...part.querySelectorAll("polygon")].flatMap(points);
      expect(corners).toContainEqual([239.9, 156.75]);
    }
  });

  it("carries none of the design file's arrows, which the recording does not show", () => {
    const heads = [...drawing.querySelectorAll("polyline")].filter(
      (line) => line.getAttribute("stroke") === "#a67c4e",
    );
    expect(heads).toEqual([]);
  });
});

describe("the encrypted link", () => {
  const drawing = parse(read("encrypted-link.svg"));
  const { style, keyframes } = rulesOf(drawing);

  it("sends three rings out from the lock, a third of the loop apart", () => {
    const rings = [...drawing.querySelectorAll(".shl-r")];
    expect(rings.map((ring) => ring.tagName)).toEqual(["ellipse", "ellipse", "ellipse"]);
    const rule = (selector: string) => style.find((r) => r.selectorText === selector)!.style;
    expect(rule(".shl-r").getPropertyValue("animation")).toMatch(/\b3\.6s\b.*\binfinite$/);
    expect(rule(".shl-r2").getPropertyValue("animation-delay")).toBe("-1.2s");
    expect(rule(".shl-r3").getPropertyValue("animation-delay")).toBe("-2.4s");
  });

  it("starts and ends each ring unseen, so its turn shows no jump", () => {
    const stops = keyframes.get("shl-r")!;
    expect(stops.get("0%")!.getPropertyValue("opacity")).toBe("0");
    expect(stops.get("100%")!.getPropertyValue("opacity")).toBe("0");
  });

  it("shows all three rings in the still, each at its own size", () => {
    const rings = [...parse(read("encrypted-link-still.svg")).querySelectorAll(".shl-r")];
    const sizes = rings.map((ring) => ring.getAttribute("transform"));
    expect(new Set(sizes).size).toBe(3);
    for (const ring of rings) expect(Number(ring.getAttribute("opacity"))).toBeGreaterThan(0);
  });
});
