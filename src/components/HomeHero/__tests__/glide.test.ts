import {
  DRIFT_RETURN_MS,
  FRAME_MS,
  GLIDE_END,
  GLIDE_TAU_MS,
  MAX_FRAMES,
  glideFrames,
  planGlide,
  type GlideState,
} from "../glide";

/**
 * The scroll's glide as a plan, and the plan as keyframes. Pure numbers, so
 * the shape of the motion is pinned here and StripControls.test.tsx covers
 * when a glide starts, joins another and ends.
 */

const PASS = 64_000;
// What GLIDE_END leaves off the end, on the drift's clock.
const TAIL = GLIDE_END * GLIDE_TAU_MS;

const down = (extra: number): GlideState => ({ at: 10_000, base: 1, extra, drift: 1 });
const up = (extra: number): GlideState => ({ at: 200_000, base: 1, extra: -extra, drift: 1 });
const speed = (plan: ReturnType<typeof planGlide>, t: number) => {
  const { base, extra } = plan.state(t);
  return base + extra;
};

describe("planGlide", () => {
  test("stops with the page: nine tenths of a scroll is spent within a quarter second", () => {
    expect(1 - Math.exp(-250 / GLIDE_TAU_MS)).toBeGreaterThan(0.9);
  });

  test("starts exactly where and as fast as it is asked to", () => {
    const plan = planGlide(down(40));
    expect(plan.state(0)).toEqual(down(40));
  });

  test("going on, runs the scroll's part on top of the drift, and ends at the drift's speed", () => {
    const plan = planGlide(down(40));
    const end = plan.state(plan.ms);
    expect(end.at - 10_000 - plan.ms).toBeGreaterThan(40 * GLIDE_TAU_MS - TAIL - 1e-6);
    expect(end.at - 10_000 - plan.ms).toBeLessThanOrEqual(40 * GLIDE_TAU_MS);
    expect(end.base).toBe(1);
    expect(speed(plan, plan.ms)).toBeCloseTo(1 + GLIDE_END, 6);
  });

  test("its speed only falls, and never under the drift's", () => {
    const plan = planGlide(down(40));
    for (let t = 0; t < plan.ms; t += 5) {
      expect(speed(plan, t + 5)).toBeLessThanOrEqual(speed(plan, t));
      expect(speed(plan, t)).toBeGreaterThanOrEqual(1);
    }
  });

  test("going back, the drift stands aside at once, then comes back evenly to full", () => {
    const plan = planGlide(up(40));
    expect(plan.state(0).base).toBe(0);
    const decay = GLIDE_TAU_MS * Math.log(40 / GLIDE_END);
    expect(plan.ms).toBeCloseTo(decay + DRIFT_RETURN_MS, 6);
    expect(plan.state(decay + DRIFT_RETURN_MS / 2).base).toBeCloseTo(0.5, 6);
    expect(plan.state(plan.ms).base).toBe(1);
  });

  test("no bounce: going back, its speed only rises, to the drift's and no further", () => {
    const plan = planGlide(up(40));
    for (let t = 0; t < plan.ms; t += 5) {
      expect(speed(plan, t + 5)).toBeGreaterThanOrEqual(speed(plan, t));
      expect(speed(plan, t)).toBeLessThanOrEqual(1);
    }
  });

  test("going back, it runs back the scroll's part, then on by the drift's return", () => {
    const plan = planGlide(up(40));
    const moved = plan.state(plan.ms).at - 200_000;
    expect(moved).toBeCloseTo(-40 * GLIDE_TAU_MS + TAIL + DRIFT_RETURN_MS / 2, 6);
  });

  test("after a hard scroll up it is going forward again within a second", () => {
    // 3000px at SCROLL_SPEED on a strip of 40ms a pixel.
    const plan = planGlide(up((3000 * 40 * 2.125) / GLIDE_TAU_MS));
    expect(speed(plan, 1000)).toBeGreaterThan(0);
  });

  test("a held strip glides by the scroll's part alone, and is still held after", () => {
    const plan = planGlide({ at: 1000, base: 0, extra: 40, drift: 0 });
    expect(plan.state(plan.ms).at - 1000).toBeCloseTo(40 * GLIDE_TAU_MS - TAIL, 6);
    expect(plan.state(plan.ms).base).toBe(0);
  });

  test("has nothing to run when the scroll's part is spent and the drift is at full", () => {
    expect(planGlide(down(GLIDE_END)).ms).toBe(0);
    expect(planGlide(down(0)).ms).toBe(0);
  });

  test("has a short tail, so nothing glides on long after the scroll stops", () => {
    // A 400px scroll at the desktop's speed.
    expect(planGlide(down((400 * 40 * 2.125) / GLIDE_TAU_MS)).ms).toBeLessThan(1_000);
  });
});

describe("glideFrames", () => {
  const offsets = (frames: Keyframe[]) => frames.map((frame) => Number(frame.offset));
  const percent = (frame: Keyframe) => Number.parseFloat(String(frame.translate));

  test("runs from offset 0 to 1, never back", () => {
    const frames = glideFrames(planGlide(down(40)), PASS);
    const at = offsets(frames);
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBe(1);
    for (let i = 1; i < at.length; i += 1) expect(at[i]!).toBeGreaterThanOrEqual(at[i - 1]!);
  });

  test("starts where the strip is, as the drift's keyframes place it", () => {
    const frames = glideFrames(planGlide(down(40)), PASS);
    expect(frames[0]).toEqual({ offset: 0, translate: "-7.8125% 0" });
  });

  test("ends where the plan does", () => {
    const plan = planGlide(down(40));
    const end = plan.state(plan.ms).at % PASS;
    expect(percent(glideFrames(plan, PASS).at(-1)!)).toBeCloseTo((-50 * end) / PASS, 9);
  });

  test("keeps the strip on its track: every frame is within one copy of the cards", () => {
    for (const plan of [planGlide(down(3_000)), planGlide(up(3_000))])
      for (const frame of glideFrames(plan, PASS)) {
        expect(percent(frame)).toBeLessThanOrEqual(0);
        expect(percent(frame)).toBeGreaterThanOrEqual(-50);
      }
  });

  test("crosses each pass going on as the end of one and the start of the next at one offset", () => {
    // From 60,000 on by about 270,000: past the ends of five passes.
    const plan = planGlide({ at: 60_000, base: 1, extra: 3_000, drift: 1 });
    const frames = glideFrames(plan, PASS);
    const crossings = frames.filter(
      (frame, i) => frame.translate === "-50% 0" && frames[i + 1]?.translate === "0% 0",
    );
    const passes = Math.floor(plan.state(plan.ms).at / PASS) - Math.floor(60_000 / PASS);
    expect(crossings).toHaveLength(passes);
    for (const crossing of crossings) {
      const next = frames[frames.indexOf(crossing) + 1]!;
      expect(next.offset).toBe(crossing.offset);
    }
  });

  test("and going back as the start of one and the end of the one before", () => {
    const plan = planGlide({ at: 70_000, base: 1, extra: -3_000, drift: 1 });
    const frames = glideFrames(plan, PASS);
    const crossings = frames.filter(
      (frame, i) => frame.translate === "0% 0" && frames[i + 1]?.translate === "-50% 0",
    );
    const passes = Math.floor(70_000 / PASS) - Math.floor(plan.state(plan.ms).at / PASS);
    expect(crossings.length).toBeGreaterThanOrEqual(passes);
    expect(passes).toBeGreaterThan(0);
  });

  test("going back from exactly a pass's start, steps into the pass before at once", () => {
    const frames = glideFrames(planGlide({ at: PASS, base: 1, extra: -40, drift: 1 }), PASS);
    expect(frames.slice(0, 3)).toEqual([
      { offset: 0, translate: "0% 0" },
      { offset: 0, translate: "0% 0" },
      { offset: 0, translate: "-50% 0" },
    ]);
  });

  test("between crossings, each frame is where the plan is at that offset", () => {
    const plan = planGlide(down(40));
    for (const frame of glideFrames(plan, PASS)) {
      const at = plan.state(Number(frame.offset) * plan.ms).at % PASS;
      expect(percent(frame)).toBeCloseTo((-50 * at) / PASS, 6);
    }
  });

  test("never hands animate() an offset outside 0 to 1, or one that falls", () => {
    // Floating point put the last offset a hair over 1 and animate() threw in
    // Chrome and WebKit, so the glide never ran (2026-12-04). Sizes and
    // places that do not divide evenly, both ways, across many passes.
    for (let n = 1; n < 400; n += 1) {
      const extra = (n % 2 ? 1 : -1) * (0.3 + n * 7.31);
      const start = { at: n * 9_973.7, base: n % 3 ? 1 : 0, extra, drift: n % 5 ? 1 : 0 };
      const at = offsets(glideFrames(planGlide(start), PASS + n));
      expect(at[0]).toBe(0);
      expect(at.at(-1)).toBe(1);
      for (let i = 0; i < at.length; i += 1) {
        expect(at[i]).toBeGreaterThanOrEqual(0);
        expect(at[i]).toBeLessThanOrEqual(1);
        if (i) expect(at[i]!).toBeGreaterThanOrEqual(at[i - 1]!);
      }
    }
  });

  test("samples every FRAME_MS, at most MAX_FRAMES times", () => {
    const short = planGlide(down(2));
    const samples = (plan: ReturnType<typeof planGlide>) =>
      glideFrames(plan, PASS).filter((frame) => !/^(0|-50)% 0$/.test(String(frame.translate)))
        .length;
    expect(samples(short)).toBeLessThanOrEqual(Math.ceil(short.ms / FRAME_MS) + 1);
    expect(samples(planGlide(down(1e9)))).toBeLessThanOrEqual(MAX_FRAMES + 1);
  });
});
