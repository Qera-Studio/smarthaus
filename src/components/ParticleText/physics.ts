/**
 * The particle field's force model, as pure functions: reading the canvas back
 * is slower than the spring's recovery, so this is where it can be tested.
 */

/** Repulsion reach, in CSS px. Wide, softened by FALLOFF_POWER into a swell, not a hole. */
export const RADIUS = 190;

/** Above 1 pulls strength in from the rim toward the cursor while keeping the outer reach. */
export const FALLOFF_POWER = 1.7;

/** Radius of the cursor dot, in CSS px. Keep in step with `<circle r="8">` in globals.scss. */
const CURSOR_RADIUS = 8;

/** Clear space between the cursor dot's edge and the nearest particle, in CSS px. */
const CURSOR_MARGIN = 4;

/** The bubble round the cursor that no particle enters, in CSS px. Sized from the
 *  dot, so particles never bury it. A position clamp, not a force, so a fast
 *  pointer cannot outrun it; with STATIC_PUSH at 0 it alone sets the clearance at rest. */
export const CLEAR_RADIUS = CURSOR_RADIUS + CURSOR_MARGIN;

/** Push from a still cursor. Zero on purpose: it displaces only what the bubble covers. */
export const STATIC_PUSH = 0;

/** Extra push per unit of pointer speed — the real energy source. */
export const SPEED_PUSH = 2.6;

/** Pointer speed, in CSS px/frame, at which the warp saturates: an ordinary sweep, not a flick. */
export const SPEED_MAX = 22;

/** Tangential share of the push at full speed. Low: the brief is a radial bloom, not a whip. */
export const ORBIT_MAX = 0.42;

/** How far a particle may stray from its origin, in CSS px: this, not force, limits the bloom. */
export const MAX_OFFSET = 92;

/** Pull toward home. Weak, so particles drift back over about a second rather than snap. */
export const SPRING = 0.022;

/** Velocity retained per frame. High: the main value behind the floaty coast. */
export const FRICTION = 0.955;

/** Downward acceleration in CSS px/frame², scaled by displacement at the call site. */
export const GRAVITY = 0.055;

/** Pointer speeds below this count as stopped, so sub-pixel jitter adds nothing. */
export const SPEED_DEADZONE = 0.35;

// Idle drift: each particle wanders round its origin, so an untouched field breathes.

/** Peak wander from origin, in CSS px. Small, so the glyphs stay legible. */
export const DRIFT_AMPLITUDE = 1.5;

/** Radians per frame: a cycle of just under ten seconds, too slow to read as a pulse. */
export const DRIFT_SPEED = 0.011;

/** Pull toward the drifting target. Low, so the drift is followed loosely. */
export const DRIFT_PULL = 0.014;

/** easeInOutSine. */
export function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

/** Share of the push a particle at `dist` CSS px receives: 0 at RADIUS, 1 at the cursor. */
export function falloff(dist: number): number {
  if (dist >= RADIUS) return 0;
  return easeInOutSine(1 - dist / RADIUS) ** FALLOFF_POWER;
}

/**
 * A particle's drifting target, as an offset from its origin in CSS px. Seeded
 * by `phase`, since a shared phase makes the whole field pulse in unison.
 */
export function driftOffset(phase: number, t: number): { dx: number; dy: number } {
  return {
    dx: Math.sin(t * DRIFT_SPEED + phase) * DRIFT_AMPLITUDE,
    // Detuned against the horizontal, so the path is an open Lissajous wander.
    dy: Math.cos(t * DRIFT_SPEED * 0.73 + phase * 1.31) * DRIFT_AMPLITUDE,
  };
}

/**
 * Smooths a raw per-frame pointer delta. Rises fast so a flick registers at
 * once, falls slower so the warp eases out; under the deadzone it is exactly 0.
 */
export function smoothSpeed(previous: number, raw: number): number {
  const next = previous + (raw - previous) * (raw > previous ? 0.55 : 0.12);
  return next < SPEED_DEADZONE ? 0 : next;
}

/** Magnitude of the repulsion at a given pointer speed, before falloff. */
export function pushMagnitude(speed: number): number {
  return STATIC_PUSH + SPEED_PUSH * speed;
}

/** Tangential share of the push: 0 when still, so nothing circles a parked cursor. */
export function orbitShare(speed: number): number {
  return ORBIT_MAX * Math.min(speed / SPEED_MAX, 1);
}

/**
 * The repulsion force on one particle.
 *
 * @param dist  distance from pointer to particle
 * @param rx,ry unit vector pointing from pointer to particle
 * @param speed smoothed pointer speed
 * @returns the force to add to the particle's velocity this frame
 */
export function repulsion(
  dist: number,
  rx: number,
  ry: number,
  speed: number,
): { fx: number; fy: number } {
  if (dist >= RADIUS) return { fx: 0, fy: 0 };

  const orbit = orbitShare(speed);
  const force = falloff(dist) * pushMagnitude(speed) * 0.06;

  // Perpendicular to the radial direction: carries particles around the cursor.
  const tx = -ry;
  const ty = rx;

  return {
    fx: (rx * (1 - orbit) + tx * orbit) * force,
    fy: (ry * (1 - orbit) + ty * orbit) * force,
  };
}

/**
 * The simulation's clock. Every constant above was tuned at 60 frames a
 * second, so the physics steps at that rate on every display.
 */
export const STEP_MS = 1000 / 60;

/**
 * The most steps one frame may run. Past this the simulation slows down rather
 * than catching up, so a backgrounded tab resuming, or a device too slow to
 * keep up, never runs seconds of physics in one frame and flings the field.
 */
export const MAX_STEPS = 4;

/**
 * Turns the time since the last frame into whole simulation steps.
 *
 * @param elapsed ms since the previous frame; negative is treated as 0
 * @param carry the fraction of a step left over from previous frames
 * @returns steps to run now, and the remainder to carry forward. When the
 *   frame owes more than MAX_STEPS the remainder is dropped, not banked.
 */
export function fixedSteps(elapsed: number, carry: number): { steps: number; carry: number } {
  const total = carry + Math.max(0, elapsed);
  const steps = Math.floor(total / STEP_MS);
  if (steps > MAX_STEPS) return { steps: MAX_STEPS, carry: 0 };
  return { steps, carry: total - steps * STEP_MS };
}
