/**
 * The page's scroll gliding the hero strip, worked out whole when the scroll
 * comes, and run by the browser as one animation (StripControls).
 *
 * Until 2026-12-04 a timer stepped the drift's speed down every 33ms. On a
 * starved main thread the timer fired late while the browser kept running the
 * raised speed, so a slow phone flung the strip far past what the scroll
 * asked: CI's iPhone 17 ran 153s of the strip's clock in 2.6s of the page's.
 * A plan has its distance fixed when it is made, so however late the page's
 * script runs, the strip travels what the scroll added and stops there.
 *
 * Times are ms of the page. Places and distances are ms of the drift's own
 * clock (its CSS animation's currentTime), one pass being its duration.
 */

/**
 * How far the strip runs, in all, for each pixel the page scrolls, from lg: on
 * along its drift going down, back going up. Tuned by eye (Shivanshu,
 * 2026-11-04).
 */
export const SCROLL_SPEED = 2.125;

/**
 * The same below lg. A phone's card is about as wide as a laptop's, since the
 * strip is a share of the screen's height, but the screen is a third as wide
 * and a flick scrolls far: at SCROLL_SPEED a 600px flick ran some 1,275px of
 * strip, three cards past (Shivanshu, 2026-11-27: "far too fast"). At this it
 * runs about one card. Reasoned, not yet tuned: tune it by eye on a phone.
 */
export const PHONE_SCROLL_SPEED = 0.75;

/** What a scroll adds is spent e-fold each this long: nine tenths within 210ms. */
export const GLIDE_TAU_MS = 90;
/** Below this extra speed, a share of the drift's own, the scroll's part is over. */
export const GLIDE_END = 0.25;
/** After a scroll up, the drift comes back from nothing to full in this long. */
export const DRIFT_RETURN_MS = 400;
/** A keyframe for each this many ms of a glide, up to MAX_FRAMES. */
export const FRAME_MS = 16;
export const MAX_FRAMES = 96;

export type GlideState = {
  /** Where the strip is, on the drift's clock. */
  at: number;
  /** The drift's part of the speed: 1 at full, 0 stood aside. */
  base: number;
  /** The scroll's part of the speed, negative going back. */
  extra: number;
  /** The drift's part once the glide is over: 0 while hover or pause holds it. */
  drift: number;
};

export type GlidePlan = {
  /** How long it runs. */
  ms: number;
  /** Everything t ms in, from which a scroll during the glide starts the next. */
  state: (t: number) => GlideState;
};

/**
 * The scroll's part decays to nothing; then, if it stood aside, the drift's
 * part comes back evenly to full. Going back the drift stands aside at once:
 * left at full speed under the scroll, the strip ran back, stopped and set off
 * forward again, a bounce.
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
 * The plan as keyframes of the track's translate, sampled every FRAME_MS.
 * The drift's keyframes run 0 to -50%, one copy of the cards, so where the
 * strip crosses from one pass to the next the frames hold the end of one and
 * the start of the other at a single offset: the two copies make that the
 * same picture, and a pass of any length never runs off the track's end.
 */
export function glideFrames(plan: GlidePlan, pass: number): Keyframe[] {
  const count = Math.min(MAX_FRAMES, Math.max(1, Math.ceil(plan.ms / FRAME_MS)));
  let before = 0;
  let from = plan.state(0).at;
  const frames: Keyframe[] = [{ offset: 0, translate: place(from, pass) }];
  // Offsets must lie in [0, 1] and never fall, or animate() throws and the
  // glide never runs (found 2026-12-04, CI's Chrome and iPhone: ms * i / count
  // came to a hair over ms). So the last sample is the end itself, and every
  // offset is held between the sample before and this one.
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
