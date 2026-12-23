// The 404 field's frame loop. Stepping once per frame made the effect twice as
// strong at 120 Hz and barely moving on a slow device (CI's drag moved the field
// 15px where 66px was designed), so the field must depend on elapsed time alone.
import { act, render } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "sass";
import { ParticleText } from "../ParticleText";
import { CLEAR_RADIUS, MAX_OFFSET, MAX_STEPS, STEP_MS } from "../physics";

type Dot = { x: number; y: number; r: number };

// --- A fake 2D canvas: text rasterises to a solid block, arcs are recorded ---
// Only the field's own canvas (its class, from the style proxy) records; the
// one sampleText rasterises on has none.
let frameDots: Dot[] = [];
let paint = "";
let getContextCalls = 0;

function fakeContext(canvas: HTMLCanvasElement) {
  return {
    font: "",
    fillStyle: "",
    textAlign: "",
    textBaseline: "",
    measureText: (line: string) => ({ width: line.length * 60 }),
    fillText() {},
    // Opaque across the middle band of whatever canvas asks, so sampleText
    // keeps a real, deterministic field of particles.
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let y = Math.floor(height * 0.3); y < Math.floor(height * 0.7); y += 1) {
        for (let x = Math.floor(width * 0.2); x < Math.floor(width * 0.8); x += 1) {
          data[(y * width + x) * 4 + 3] = 255;
        }
      }
      return { data };
    },
    clearRect: () => {
      if (canvas.classList.contains("canvas")) frameDots = [];
    },
    beginPath() {},
    arc: (x: number, y: number, r: number) => {
      if (canvas.classList.contains("canvas")) frameDots.push({ x, y, r });
    },
    fill() {
      if (canvas.classList.contains("canvas")) paint = this.fillStyle;
    },
  };
}

// --- A controllable animation frame clock ------------------------------------
let queued: FrameRequestCallback[] = [];

function runFrame(now: number) {
  const callbacks = queued;
  queued = [];
  for (const callback of callbacks) callback(now);
}

// The stage's visibility, as an IntersectionObserver would report it.
let visible: (isIntersecting: boolean) => void = () => {};
let watching = 0;

const originals = {
  IntersectionObserver: window.IntersectionObserver,
  matchMedia: window.matchMedia,
  ResizeObserver: window.ResizeObserver,
  raf: window.requestAnimationFrame,
  caf: window.cancelAnimationFrame,
  getContext: HTMLCanvasElement.prototype.getContext,
  rect: Element.prototype.getBoundingClientRect,
};

/** `hover`: whether any pointer can hover, false on a phone. */
function stubMotion(reduce: boolean, hover = true) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce") ? reduce : query.includes("hover") ? hover : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  frameDots = [];
  paint = "";
  queued = [];
  getContextCalls = 0;
  stubMotion(false);
  watching = 0;
  window.IntersectionObserver = class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      visible = (isIntersecting) => act(() => callback([{ isIntersecting }]));
    }
    observe() {
      watching += 1;
    }
    disconnect() {
      watching -= 1;
    }
  } as unknown as typeof IntersectionObserver;
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.requestAnimationFrame = (callback: FrameRequestCallback) => {
    queued.push(callback);
    return queued.length;
  };
  window.cancelAnimationFrame = () => {
    queued = [];
  };
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    getContextCalls += 1;
    return fakeContext(this);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  Element.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, right: 300, bottom: 120, width: 300, height: 120 }) as DOMRect;
  // Deterministic jitter, so two mounts build identical fields.
  jest.spyOn(Math, "random").mockReturnValue(0.5);
});

afterEach(() => {
  window.IntersectionObserver = originals.IntersectionObserver;
  window.matchMedia = originals.matchMedia;
  window.ResizeObserver = originals.ResizeObserver;
  window.requestAnimationFrame = originals.raf;
  window.cancelAnimationFrame = originals.caf;
  HTMLCanvasElement.prototype.getContext = originals.getContext;
  Element.prototype.getBoundingClientRect = originals.rect;
  jest.restoreAllMocks();
});

function mount() {
  const result = render(<ParticleText text="404" label="404" />);
  return { ...result, canvas: result.container.querySelector("canvas") };
}

// jsdom has no PointerEvent; the component reads pointerType off a MouseEvent.
function point(type: string, x: number, y: number, pointerType = "mouse") {
  const event = new MouseEvent(type, { clientX: x, clientY: y });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  window.dispatchEvent(event);
}
const mouse = (x: number) => point("pointermove", x, 60);

/**
 * One mount, one drag, sampled at the given frame interval. The pointer moves
 * on the same wall-clock schedule whatever the frame rate, as a real hand
 * would: every 25ms from x=40 to x=260, then rests. Returns the field as drawn
 * after `duration` ms.
 */
function simulate(frameMs: number, duration = 1000): Dot[] {
  const { unmount } = mount();
  let nextMove = 0;
  let x = 40;
  act(() => {
    runFrame(0);
    for (let now = frameMs; now <= duration + 1e-6; now += frameMs) {
      while (nextMove <= now && x <= 260) {
        mouse(x);
        x += 11;
        nextMove += 25;
      }
      runFrame(now);
    }
  });
  const dots = frameDots;
  unmount();
  return dots;
}

const displacement = (a: Dot[], b: Dot[]) =>
  a.reduce((sum, dot, i) => sum + Math.hypot(dot.x - b[i]!.x, dot.y - b[i]!.y), 0) / a.length;

describe("ParticleText frame loop", () => {
  it("builds a field and draws it on the first frame", () => {
    mount();
    act(() => runFrame(0));
    expect(frameDots.length).toBeGreaterThan(50);
  });

  it("owes no physics on the first frame, so nothing moves before time passes", () => {
    mount();
    act(() => runFrame(0));
    const first = frameDots;
    act(() => runFrame(0));
    expect(displacement(first, frameDots)).toBe(0);
  });

  it("does not advance on a frame that arrives before a step is due", () => {
    mount();
    act(() => runFrame(0));
    const before = frameDots;
    act(() => runFrame(STEP_MS / 3));
    expect(displacement(before, frameDots)).toBe(0);
  });

  it("advances once a step is due, even with the pointer parked", () => {
    // The idle drift runs on the step clock too.
    mount();
    act(() => runFrame(0));
    const before = frameDots;
    act(() => {
      for (let i = 1; i <= 30; i += 1) runFrame(i * STEP_MS);
    });
    expect(displacement(before, frameDots)).toBeGreaterThan(0);
  });

  it("moves the field when the pointer sweeps across it", () => {
    const rest = simulate(1000 / 60, 0);
    const swept = simulate(1000 / 60, 400);
    expect(displacement(rest, swept)).toBeGreaterThan(1);
  });

  // Field energy: the mean distance of every particle from where it rests,
  // compared rather than positions because a slower display samples the
  // pointer less often. Measured with the fix: every rate within 1% to 7% of
  // 60 Hz; stepping once per frame put the same ratios between 0.3 and 1.9.
  const energy = (hz: number, t: number) =>
    displacement(simulate(1000 / 60, 0), simulate(1000 / hz, t));

  it.each([
    [120, 300],
    [120, 800],
    [144, 300],
    [30, 300],
    [30, 800],
  ])("moves the field as much at %i Hz as at 60 Hz, %i ms into the drag", (hz, t) => {
    const ratio = energy(hz, t) / energy(60, t);
    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(1.1);
  });

  it("would fail that check if the physics stepped once per frame", () => {
    // Once-per-frame stepping at 30 Hz runs 300ms of drag as 150ms of physics.
    const ratio = energy(60, 150) / energy(60, 300);
    expect(ratio < 0.9 || ratio > 1.1).toBe(true);
  });

  it("caps a long gap at MAX_STEPS instead of running seconds of physics at once", () => {
    // A backgrounded tab resuming reports a huge gap.
    const resumed = mount();
    act(() => {
      runFrame(0);
      runFrame(10_000);
    });
    const afterGap = frameDots;
    resumed.unmount();

    mount();
    act(() => {
      runFrame(0);
      runFrame(MAX_STEPS * STEP_MS + 0.01);
    });
    expect(displacement(afterGap, frameDots)).toBeLessThan(1e-9);
  });

  it("drops the remainder after a capped gap rather than banking it", () => {
    // Carried, the next frame would run a burst of catch-up steps; it must run
    // one. A step and a half, so float rounding at the boundary cannot decide it.
    const capped = mount();
    act(() => {
      runFrame(0);
      runFrame(10_000);
      runFrame(10_000 + STEP_MS * 1.5);
    });
    const afterNext = frameDots;
    capped.unmount();

    mount();
    act(() => {
      runFrame(0);
      runFrame(MAX_STEPS * STEP_MS + 0.01);
      runFrame(MAX_STEPS * STEP_MS + 0.01 + STEP_MS * 1.5);
    });
    expect(displacement(afterNext, frameDots)).toBeLessThan(1e-9);
  });

  it("never starts the loop under reduced motion, and renders no canvas", () => {
    stubMotion(true);
    const { canvas } = mount();
    expect(canvas).toBeNull();
    expect(queued).toHaveLength(0);
    expect(getContextCalls).toBe(0);
  });

  it("shows the text, and keeps no canvas, where the browser refuses a 2D context", () => {
    HTMLCanvasElement.prototype.getContext = (() =>
      null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    const { canvas, container } = mount();
    expect(canvas).toBeNull();
    expect(container.querySelector("[data-hidden]")).toBeNull();
    expect(container).toHaveTextContent("404");
    expect(queued).toHaveLength(0);
  });

  it("stops the loop on unmount", () => {
    const { unmount } = mount();
    act(() => runFrame(0));
    expect(queued).toHaveLength(1);
    unmount();
    expect(queued).toHaveLength(0);
  });
});

describe("ParticleText runs only while there is something to move", () => {
  const steps = (from: number, count: number) =>
    act(() => {
      for (let i = 1; i <= count; i += 1) runFrame(from + i * STEP_MS);
    });

  it("stops while the stage is off screen, and comes back without a jump", () => {
    mount();
    act(() => runFrame(0));
    visible(false);
    steps(0, 1);
    expect(queued).toHaveLength(0);
    const stopped = frameDots;
    visible(true);
    expect(queued).toHaveLength(1);
    // A minute later: the first frame back owes no steps.
    act(() => runFrame(60_000));
    expect(displacement(stopped, frameDots)).toBe(0);
    expect(queued).toHaveLength(1);
  });

  it("starts no second loop when told it is on screen while running", () => {
    mount();
    visible(true);
    expect(queued).toHaveLength(1);
  });

  it("draws the field at once where nothing can hover, and runs no loop until a finger lands", () => {
    stubMotion(false, false);
    mount();
    expect(frameDots.length).toBeGreaterThan(50);
    expect(queued).toHaveLength(0);
    point("pointermove", 150, 150);
    expect(queued).toHaveLength(0);
    point("pointerdown", 150, 150, "touch");
    expect(queued).toHaveLength(1);
  });

  it("runs on while the finger is down, and stops once the field has settled after it lifts", () => {
    stubMotion(false, false);
    mount();
    point("pointerdown", 150, 150, "touch");
    steps(0, 400);
    expect(queued).toHaveLength(1);
    point("pointerup", 150, 150, "touch");
    steps(400 * STEP_MS, 179);
    expect(queued).toHaveLength(1);
    steps(579 * STEP_MS, 1);
    expect(queued).toHaveLength(0);
    // Settled: nothing is left in the bubble the finger made.
    expect(
      Math.min(...frameDots.map((dot) => Math.hypot(dot.x - 150, dot.y - 150) - dot.r)),
    ).toBeLessThan(CLEAR_RADIUS);
  });

  it("stays still where nothing can hover while the stage is off screen, even under a finger", () => {
    stubMotion(false, false);
    mount();
    visible(false);
    point("pointerdown", 150, 150, "touch");
    expect(queued).toHaveLength(0);
  });

  it("draws a field standing still again when the stage changes size", () => {
    stubMotion(false, false);
    let resize = () => {};
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    mount();
    frameDots = [];
    act(() => resize());
    expect(frameDots.length).toBeGreaterThan(50);
    expect(queued).toHaveLength(0);
  });

  it("stops watching the stage on unmount", () => {
    const { unmount } = mount();
    expect(watching).toBe(1);
    unmount();
    expect(watching).toBe(0);
  });
});

// The stage is 300x120 with no side gutter, so the field's middle is at
// (150, 150), where a particle rests (Math.random is pinned: no jitter).
describe("ParticleText under a pointer", () => {
  let now = 0;
  const dpr = window.devicePixelRatio;

  beforeEach(() => {
    now = 0;
  });

  afterEach(() => {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      writable: true,
      value: dpr,
    });
  });

  /** Mounts and draws the first frame, which runs no physics: the field at rest. */
  function rest() {
    const view = mount();
    act(() => runFrame(0));
    return view;
  }

  /** `count` frames at 60 Hz, one physics step each. */
  function frames(count: number) {
    act(() => {
      for (let i = 0; i < count; i += 1) runFrame((now += STEP_MS));
    });
  }

  /** How near the nearest particle's drawn body comes to (x, y). */
  const clearance = (x: number, y: number) =>
    Math.min(...frameDots.map((dot) => Math.hypot(dot.x - x, dot.y - y) - dot.r));

  it("keeps every particle's body, not just its centre, out of the bubble round the cursor", () => {
    rest();
    expect(clearance(150, 150)).toBeLessThan(0);
    point("pointermove", 150, 150);
    frames(30);
    expect(clearance(150, 150)).toBeGreaterThanOrEqual(CLEAR_RADIUS - 1e-9);
  });

  it("loses no particle the pointer lands exactly on, a push with no direction", () => {
    rest();
    const count = frameDots.length;
    point("pointermove", 150, 150);
    frames(1);
    expect(frameDots).toHaveLength(count);
    expect(frameDots.every((dot) => Number.isFinite(dot.x) && Number.isFinite(dot.y))).toBe(true);
  });

  it("pushes a particle that lands dead on the cursor out along a fixed direction", () => {
    // Where the particle resting at (150, 150) is after one step on its own.
    const alone = rest();
    const k = frameDots.findIndex((dot) => dot.x === 150 && dot.y === 150);
    frames(1);
    const landing = frameDots[k]!;
    alone.unmount();
    // The same step, with the cursor waiting on that very spot.
    now = 0;
    rest();
    point("pointermove", landing.x, landing.y);
    frames(1);
    const pushed = frameDots[k]!;
    expect(pushed.x).toBeCloseTo(landing.x + CLEAR_RADIUS + pushed.r, 9);
    expect(pushed.y).toBe(landing.y);
  });

  it("holds a flung particle at MAX_OFFSET from home, however hard the sweep", () => {
    rest();
    const home = frameDots;
    let farthest = 0;
    // Hard sideways swings through the middle of the field.
    for (let swing = 0; swing <= 40; swing += 1) {
      const x = 150 + 150 * Math.sin(swing * 0.9);
      point("pointermove", x, 150);
      frames(1);
      // The bubble is the last constraint and may push past the cage, so a
      // particle on its rim is not the cage's to hold.
      for (const [i, dot] of frameDots.entries()) {
        if (Math.hypot(dot.x - x, dot.y - 150) - dot.r <= CLEAR_RADIUS + 1e-6) continue;
        farthest = Math.max(farthest, Math.hypot(dot.x - home[i]!.x, dot.y - home[i]!.y));
      }
    }
    expect(farthest).toBeCloseTo(MAX_OFFSET, 9);
  });

  it("ignores a finger moving over the page while it is not down", () => {
    rest();
    point("pointermove", 150, 150, "touch");
    frames(30);
    expect(clearance(150, 150)).toBeLessThan(CLEAR_RADIUS);
  });

  it("drives the field with a finger while it is down, from where it landed", () => {
    rest();
    point("pointerdown", 150, 150, "touch");
    frames(30);
    expect(clearance(150, 150)).toBeGreaterThanOrEqual(CLEAR_RADIUS - 1e-9);
    point("pointermove", 100, 150, "touch");
    frames(30);
    expect(clearance(100, 150)).toBeGreaterThanOrEqual(CLEAR_RADIUS - 1e-9);
  });

  it("lets the field settle home once the finger lifts, leaving no dent where it was", () => {
    rest();
    point("pointerdown", 150, 150, "touch");
    frames(30);
    point("pointerup", 150, 150, "touch");
    frames(300);
    expect(clearance(150, 150)).toBeLessThan(CLEAR_RADIUS);
  });

  it("ignores a mouse's press and release: a mouse drives by moving, and still hovers after", () => {
    rest();
    point("pointerdown", 150, 150);
    frames(30);
    expect(clearance(150, 150)).toBeLessThan(CLEAR_RADIUS);
    point("pointermove", 150, 150);
    point("pointerup", 150, 150);
    frames(300);
    expect(clearance(150, 150)).toBeGreaterThanOrEqual(CLEAR_RADIUS - 1e-9);
  });

  it("waits for the stage to have a size, and builds the field on the resize that gives it one", () => {
    let size = { width: 0, height: 0 };
    Element.prototype.getBoundingClientRect = () =>
      ({ x: 0, y: 0, left: 0, top: 0, right: size.width, bottom: size.height, ...size }) as DOMRect;
    let resize = () => {};
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    rest();
    expect(frameDots).toHaveLength(0);
    size = { width: 300, height: 120 };
    resize();
    frames(1);
    expect(frameDots.length).toBeGreaterThan(50);
  });

  it("draws one device pixel per CSS pixel where the browser reports no density", () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 0 });
    const { canvas } = rest();
    expect([canvas!.width, canvas!.height]).toEqual([300, 120 + 2 * (MAX_OFFSET + 4)]);
    expect(frameDots.length).toBeGreaterThan(50);
  });

  it("paints in its default ink where the stage reports no colour", () => {
    jest
      .spyOn(window, "getComputedStyle")
      .mockReturnValue({ getPropertyValue: () => "" } as unknown as CSSStyleDeclaration);
    rest();
    expect(paint).toBe("#14110e");
  });

  it("sizes the type by the height budget where the font measures no width", () => {
    const fonts: string[] = [];
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
      return {
        ...fakeContext(this),
        measureText: () => ({ width: 0 }),
        fillText(this: { font: string }) {
          fonts.push(this.font);
        },
      };
    } as unknown as typeof HTMLCanvasElement.prototype.getContext;
    render(<ParticleText text="COMING SOON" label="Coming soon" />);
    expect(fonts).toEqual([`800 ${120 * 0.92}px Manrope, system-ui, sans-serif`]);
  });
});

// The server HTML carries no style attribute, which the strict CSP twin
// reports (2026-12-04).
describe("ParticleText without style attributes", () => {
  const scss = compile(join(__dirname, "../ParticleText.module.scss")).css.replace(/\s+/g, " ");

  it("marks the stage with the longest line's length and the line count", () => {
    const { container, unmount } = render(<ParticleText text="404" label="404" />);
    const stage = container.firstElementChild!;
    expect(stage).toHaveAttribute("data-ch", "3");
    expect(stage).toHaveAttribute("data-lines", "1");
    unmount();
    const stacked = render(<ParticleText text={["COMING", "SOON"]} label="Coming soon" />);
    expect(stacked.container.firstElementChild).toHaveAttribute("data-ch", "6");
    expect(stacked.container.firstElementChild).toHaveAttribute("data-lines", "2");
  });

  it("renders no style attribute before the script runs", () => {
    stubMotion(true);
    const { container } = render(<ParticleText text={["COMING", "SOON"]} label="Coming soon" />);
    expect(container.querySelector("[style]")).toBeNull();
  });

  it("hangs the canvas by the bleed from the script that sizes it", () => {
    const { canvas } = mount();
    act(() => runFrame(0));
    expect(canvas!.style.getPropertyValue("--particle-canvas-bleed")).toMatch(/^\d+px$/);
    expect(canvas!.style.getPropertyValue("--particle-canvas-bleed-inline")).toMatch(/^\d+px$/);
  });

  it("turns the lengths its callers pass into the fallback's inputs, and only those", () => {
    // Every use outside the tests passes its text as one literal line, so its
    // length is read from the source: a rule no caller needs is dead weight.
    const SRC = join(__dirname, "../../..");
    const tsx = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : tsx(path);
        return entry.name.endsWith(".tsx") ? [path] : [];
      });
    const texts = tsx(SRC).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/<ParticleText\b[^>]*>/g)].map(
        ([tag]) => tag.match(/\btext="([^"]*)"/)?.[1],
      ),
    );
    expect(texts.length).toBeGreaterThan(0);
    expect(texts).not.toContain(undefined);
    const declared = (attribute: string) =>
      new Set(
        [
          ...scss.matchAll(
            new RegExp(
              `\\.stage\\[data-${attribute}="(\\d+)"\\] \\{ --particle-fallback-${attribute}: \\1; \\}`,
              "g",
            ),
          ),
        ].map((match) => match[1]),
      );
    expect(declared("ch")).toEqual(new Set(texts.map((text) => String(text!.length))));
    expect(declared("lines")).toEqual(new Set(["1"]));
    expect(scss.match(/\.stage\[data-/g)).toHaveLength(2);
  });
});

describe("ParticleText's fallback lines", () => {
  it("keeps a blank line in a stacked lockup blank, rather than printing undefined", () => {
    stubMotion(true);
    const { container } = render(
      <ParticleText text={["COMING", "", "SOON"]} label="Coming soon" />,
    );
    const lines = [...container.querySelectorAll(".fallbackLine")].map((line) => line.textContent);
    expect(lines).toEqual(["Coming", "", "Soon"]);
    expect(container.firstElementChild).toHaveAttribute("data-ch", "6");
  });
});
