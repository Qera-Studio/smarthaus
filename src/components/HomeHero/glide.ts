/**
 * The hero strip's glide after a fling, planned whole as the hand lets go and
 * run by the browser as one animation (StripControls). Not a timer: on a
 * starved main thread one fired late and flung the strip far past the fling.
 *
 * Times are ms of the page. Places and distances are ms of the drift's own
 * clock (its CSS animation's currentTime), one pass being its duration.
 */

/** What a fling adds is spent e-fold each this long: nine tenths within 210ms. */
export const GLIDE_TAU_MS = 90;
/** Below this extra speed, a share of the drift's own, the fling's part is over. */
export const GLIDE_END = 0.25;
/** After a flick back, the drift comes back from nothing to full in this long. */
export const DRIFT_RETURN_MS = 400;
/** A keyframe for each this many ms of a glide, up to MAX_FRAMES. */
export const FRAME_MS = 16;
export const MAX_FRAMES = 96;

export type GlideState = {
  /** Where the strip is, on the drift's clock. */
  at: number;
  /** The drift's part of the speed: 1 at full, 0 stood aside. */
  base: number;
  /** The fling's part of the speed, negative going back. */
  extra: number;
  /** The drift's part once the glide is over: 0 while hover or pause holds it. */
  drift: number;
};

export type GlidePlan = {
  /** How long it runs. */
  ms: number;
  /** Everything t ms in, from which a fling during the glide starts the next. */
  state: (t: number) => GlideState;
};

/**
 * The fling's part decays to nothing, then the drift's part ramps back evenly.
 * A fling back stands the drift aside at once, or the strip bounces.
 */
export function planGlide(start: GlideState): GlidePlan {
  const { at, extra, drift } = start;
  const base = extra < 0 ? 0 : start.base;
  const size = Math.abs(extra);
  const decay = size > GLIDE_END ? GLIDE_TAU_MS * Math.log(size / GLIDE_END) : 0;
  const ramp = Math.abs(drift - base) * DRIFT_RETURN_MS;
  const gain = ramp ? (drift - base) / ramp : 0;
  const spent = (t: number) => extra * GLIDE_TAU_MS * (1 - Math.exp(-t / GLIDE_TAU_MS));
  const decayed = at + base * decay + spent(decay);
  const state = (t: number): GlideState => {
    if (t <= decay)
      return {
        at: at + base * t + spent(t),
        base,
        extra: extra * Math.exp(-t / GLIDE_TAU_MS),
        drift,
      };
    const s = Math.min(t - decay, ramp);
    return { at: decayed + base * s + (gain * s * s) / 2, base: base + gain * s, extra: 0, drift };
  };
  return { ms: decay + ramp, state };
}

/** The strip's translate at a place on the drift's clock, as its keyframes put it. */
const place = (at: number, pass: number) => `${(-50 * (((at % pass) + pass) % pass)) / pass}% 0`;

/**
 * The plan as keyframes of the track's translate, sampled every FRAME_MS. At
 * each pass boundary the frames jump between -50% and 0 at one offset: the two
 * copies make it the same picture, so the glide never runs off the track.
 */
export function glideFrames(plan: GlidePlan, pass: number): Keyframe[] {
  const count = Math.min(MAX_FRAMES, Math.max(1, Math.ceil(plan.ms / FRAME_MS)));
  let before = 0;
  let from = plan.state(0).at;
  const frames: Keyframe[] = [{ offset: 0, translate: place(from, pass) }];
  // Offsets must lie in [0, 1] and never fall, or animate() throws; float
  // error put ms * i / count a hair over ms, so the last sample is the end.
  const at = (t: number) => Math.min(1, Math.max(0, t / plan.ms));
  for (let i = 1; i <= count; i += 1) {
    const t = i === count ? plan.ms : (plan.ms * i) / count;
    const to = plan.state(t).at;
    const offset = (edge: number) =>
      at(
        Math.min(t, Math.max(before, before + ((edge * pass - from) / (to - from)) * (t - before))),
      );
    // Half-open each way, so a sample on an edge is crossed exactly once.
    if (to > from)
      for (let edge = Math.floor(from / pass) + 1; edge * pass <= to; edge += 1)
        frames.push(
          { offset: offset(edge), translate: "-50% 0" },
          { offset: offset(edge), translate: "0% 0" },
        );
    else
      for (let edge = Math.floor(from / pass); edge * pass > to; edge -= 1)
        frames.push(
          { offset: offset(edge), translate: "0% 0" },
          { offset: offset(edge), translate: "-50% 0" },
        );
    frames.push({ offset: at(t), translate: place(to, pass) });
    before = t;
    from = to;
  }
  return frames;
}
