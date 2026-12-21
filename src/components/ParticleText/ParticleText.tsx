"use client";

import { useEffect, useRef, useState } from "react";
import {
  CLEAR_RADIUS,
  DRIFT_PULL,
  FRICTION,
  GRAVITY,
  MAX_OFFSET,
  RADIUS,
  SPRING,
  driftOffset,
  falloff,
  orbitShare,
  pushMagnitude,
  smoothSpeed,
  fixedSteps,
} from "./physics";
import { sampleText, type Particle } from "./sampleText";
import styles from "./ParticleText.module.scss";

type ParticleTextProps = {
  /** The glyphs to render as particles; an array stacks centred lines. Cost is per particle. */
  text: string | readonly string[];
  /** Accessible text: the canvas is decorative, so this is what is announced and crawled. */
  label: string;
  /** Pass "h1" where this is the page's heading, so no hidden duplicate heading is needed. */
  as?: "h1" | "span";
};

// The force model and its constants live in ./physics.ts, pure, so they can be unit-tested.

/** Sample spacing in device px, the main cost lever. 3, not 4: a drifting field reads thinner. */
const GAP = 3;

/**
 * How far the canvas extends past the stage on every side, in CSS px: a
 * particle's furthest reach plus slack for its drawn radius, so the canvas edge
 * never clips one.
 */
const BLEED = MAX_OFFSET + 4;

/**
 * Steps the field keeps running after a finger lifts on a screen nothing can
 * hover over, for it to settle home: three seconds at 60 Hz. Then it stands.
 */
const SETTLE_STEPS = 180;

/**
 * Text rendered as a field of particles that bloom away from a moving pointer.
 *
 * A requestAnimationFrame canvas, a documented exception to the motion stack
 * (docs/project-guide.md, Motion stack): the same effect in DOM needs 400+
 * animated nodes, and it ships only on the 404s.
 *
 * Pointer velocity is the energy source: a parked cursor pushes nothing, so
 * nothing circles it. Forces per step: repulsion (mostly radial, a little swirl
 * with speed), gravity scaled by displacement (unscaled, it sags the glyphs
 * under a hovering cursor), a weak spring to a drifting home, friction. Two
 * position clamps follow, so they hold whatever the forces did: MAX_OFFSET from
 * home, and nothing inside CLEAR_RADIUS of the cursor.
 *
 * Touch drives it only while a finger is down, and nothing is preventDefaulted:
 * the glyphs cover most of a phone screen, so the page must still scroll.
 *
 * The loop runs only while there is something to move: on screen, and where
 * nothing can hover, from a finger landing until the field has settled. In
 * between, the last frame stands, so an idle phone spends nothing on it.
 *
 * Reduced motion is checked here in JS: `_reset.scss` cannot stop a rAF loop.
 */
export function ParticleText({ text, label, as: Tag = "span" }: ParticleTextProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // Starts static so the server HTML and the first client paint agree (hydration).
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    // Reduced motion is the only gate: a touch drag drives the field too.
    const sync = () => setAnimated(!motionQuery.matches);
    sync();
    motionQuery.addEventListener("change", sync);
    return () => motionQuery.removeEventListener("change", sync);
  }, []);

  // Joined so the effect's deps compare by content, not by a caller's fresh array.
  // `Array.isArray` does not narrow a `readonly string[]`, hence typeof.
  const lineKey = typeof text === "string" ? text : text.join("\u0000");

  useEffect(() => {
    if (!animated) return;
    const lines: readonly string[] = lineKey.split("\u0000");
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    // A browser can refuse the context (canvas blocked, too many live). The
    // text is hidden while the canvas stands in for it, so give the text back.
    if (!ctx) {
      setAnimated(false);
      return;
    }

    let particles: Particle[] = [];
    let frame = 0;
    let dpr = 1;
    // Pointer in CSS px, relative to the canvas; off-field until it enters.
    const pointer = { x: -9999, y: -9999 };
    let prevX = -9999;
    let prevY = -9999;
    // Smoothed pointer speed in CSS px/frame: pointermove fires irregularly, so
    // the raw delta stutters. Decays to 0 when the pointer stops.
    let speed = 0;
    // Steps, not wall-clock ms, so the drift does not jump when a tab resumes.
    let time = 0;
    let paintColor = "#14110e";

    const build = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Past 2 the particle count grows quadratically for no visible gain.
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      // The canvas hangs past the stage so a thrown particle is never clipped.
      // The glyphs are sized to the stage (rect), not the canvas, or the type
      // would grow into the bleed. Block axis: the full BLEED. Inline axis:
      // capped at the stage's side gutter, since a wider canvas made the page
      // scroll sideways; `overflow-clip-margin` would do it, but WebKit lacks it.
      const gutter = Math.max(0, (document.documentElement.clientWidth - rect.width) / 2);
      const inlineBleed = Math.min(BLEED, Math.floor(gutter));

      const cssWidth = rect.width + inlineBleed * 2;
      const cssHeight = rect.height + BLEED * 2;
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      canvas.style.inlineSize = `${cssWidth}px`;
      canvas.style.blockSize = `${cssHeight}px`;
      // Both insets come from here so they cannot disagree with the canvas's
      // size. Set by script, which no CSP restricts, not in the server HTML.
      canvas.style.setProperty("--particle-canvas-bleed-inline", `${inlineBleed}px`);
      canvas.style.setProperty("--particle-canvas-bleed", `${BLEED}px`);

      // The element's computed colour, so the particles follow the tokens.
      paintColor = getComputedStyle(wrap).getPropertyValue("color").trim() || paintColor;

      // The size is measured with the real font at a trial size, so any text
      // fits. Both budgets come from the stage (rect), not the canvas.
      const lineCount = lines.length;
      const byHeight = ((rect.height * 0.92) / lineCount) * dpr;

      const probe = 100;
      ctx.font = `800 ${probe}px Manrope, system-ui, sans-serif`;
      const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
      const byWidth = widest > 0 ? (rect.width * 0.88 * dpr * probe) / widest : byHeight;

      const size = Math.min(byHeight, byWidth);
      particles = sampleText({
        lines,
        // The bleed is symmetric, so centring in the canvas centres on the stage.
        width: canvas.width,
        height: canvas.height,
        gap: Math.max(3, Math.round(GAP * dpr)),
        font: `800 ${size}px Manrope, system-ui, sans-serif`,
        // Tight leading, so a stack reads as one mark.
        lineHeight: size * 0.92,
      });
    };

    // One 1/60 s step. `raw` is the pointer's travel this step, or null while
    // it is parked (speed is left alone).
    const step = (raw: number | null) => {
      time += 1;

      // Measured per step, not per event, so it decays when pointermove stops.
      if (raw !== null) {
        speed = smoothSpeed(speed, raw);
      }

      const orbit = orbitShare(speed);
      const pushMag = pushMagnitude(speed) * dpr;

      const px = pointer.x * dpr;
      const py = pointer.y * dpr;
      const radius = RADIUS * dpr;
      const clear = CLEAR_RADIUS * dpr;
      const maxOff = MAX_OFFSET * dpr;

      for (const p of particles) {
        const dx = p.x - px;
        const dy = p.y - py;
        const dist = Math.hypot(dx, dy) || 0.0001;

        if (dist < radius) {
          const strength = falloff(dist / dpr);

          const rx = dx / dist;
          const ry = dy / dist;
          // Tangential, weighted by `orbit`, which is 0 while the pointer is still.
          const tx = -ry;
          const ty = rx;

          const force = strength * pushMag * 0.06;
          p.vx += (rx * (1 - orbit) + tx * orbit) * force;
          p.vy += (ry * (1 - orbit) + ty * orbit) * force;
        }

        const offX0 = p.x - p.ox;
        const offY0 = p.y - p.oy;
        const off0 = Math.hypot(offX0, offY0);

        // Scaled by displacement: unscaled, it fights the spring and the glyphs sag.
        p.vy += GRAVITY * Math.min(off0 / maxOff, 1) * dpr;

        const drift = driftOffset(p.phase, time);
        const homeX = p.ox + drift.dx * dpr;
        const homeY = p.oy + drift.dy * dpr;

        // DRIFT_PULL on top, so a resting particle still follows its wander.
        p.vx += (homeX - p.x) * (SPRING + DRIFT_PULL);
        p.vy += (homeY - p.y) * (SPRING + DRIFT_PULL);

        p.vx *= FRICTION;
        p.vy *= FRICTION;
        p.x += p.vx;
        p.y += p.vy;

        // Position clamps, after integration, so a fast flick cannot tunnel
        // through them. 1: never further than MAX_OFFSET from home.
        const offX = p.x - p.ox;
        const offY = p.y - p.oy;
        const off = Math.hypot(offX, offY);
        if (off > maxOff) {
          const nx = offX / off;
          const ny = offY / off;
          p.x = p.ox + nx * maxOff;
          p.y = p.oy + ny * maxOff;
          // Drop the outward velocity so it does not buzz at the boundary.
          const outward = p.vx * nx + p.vy * ny;
          if (outward > 0) {
            p.vx -= nx * outward;
            p.vy -= ny * outward;
          }
        }

        // 2: never inside the cursor's bubble, and last, so nothing above can
        // leave one there. Inward velocity is dropped so it slides, not vibrates.
        const cdx = p.x - px;
        const cdy = p.y - py;
        const cd = Math.hypot(cdx, cdy);
        // Its drawn body must clear the bubble, not only its centre.
        const bodyClear = clear + p.r * dpr;
        if (cd < bodyClear) {
          // A particle exactly on the cursor takes a fixed direction.
          const nx = cd > 0.0001 ? cdx / cd : 1;
          const ny = cd > 0.0001 ? cdy / cd : 0;
          p.x = px + nx * bodyClear;
          p.y = py + ny * bodyClear;
          const inward = p.vx * nx + p.vy * ny;
          if (inward < 0) {
            p.vx -= nx * inward;
            p.vy -= ny * inward;
          }
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = paintColor;
      for (const p of particles) {
        // Per-particle arcs allow the jittered radii that stop it reading as halftone.
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // The physics runs on its own 60 Hz clock, the rate it was tuned at, so it
    // is the same on a 120 Hz phone and a slow runner.
    let last = -1;
    let carry = 0;
    const tick = (now: number) => {
      const due = fixedSteps(last < 0 ? 0 : now - last, carry);
      last = now;
      carry = due.carry;
      // A frame owing no step (common at 120 Hz) leaves prevX for the next one.
      if (due.steps > 0) {
        const raw =
          prevX > -9000 ? Math.hypot(pointer.x - prevX, pointer.y - prevY) / due.steps : null;
        prevX = pointer.x;
        prevY = pointer.y;
        for (let i = 0; i < due.steps; i += 1) step(raw);
        if (!dragging) settle = Math.max(0, settle - due.steps);
      }
      draw();
      frame = wanted() ? requestAnimationFrame(tick) : 0;
    };

    // prevX is parked too, so the jump to -9999 is not read as a huge speed.
    const park = () => {
      pointer.x = -9999;
      pointer.y = -9999;
      prevX = -9999;
      prevY = -9999;
      speed = 0;
    };

    // A finger drives the field only while down, or the glyphs keep a dent
    // where the last tap landed. Per event, not a media query: hybrid devices.
    let dragging = false;
    const isTouch = (event: PointerEvent) => event.pointerType !== "mouse";

    const hover = window.matchMedia("(any-hover: hover)").matches;
    let onScreen = true;
    let settle = 0;
    const wanted = () => onScreen && (hover || dragging || settle > 0);
    // From a standstill the first frame owes no steps, so nothing jumps.
    const run = () => {
      if (frame || !wanted()) return;
      last = -1;
      frame = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (isTouch(event) && !dragging) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!isTouch(event)) return;
      dragging = true;
      run();
      // prevX stays parked a frame, so the landing is not read as speed.
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!isTouch(event)) return;
      dragging = false;
      settle = SETTLE_STEPS;
      park();
    };

    // The origins are valid only for the size they were built at, and a field
    // standing still is drawn again at once.
    const rebuild = () => {
      build();
      if (!frame) draw();
    };
    rebuild();
    run();

    const observer = new ResizeObserver(rebuild);
    observer.observe(wrap);
    // Past the stage by the bleed, which a thrown particle can reach.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry!.isIntersecting;
        run();
      },
      { rootMargin: `${BLEED}px` },
    );
    visibility.observe(wrap);
    // On window: the canvas is pointer-events:none, so links under it work.
    // Passive, so a drag across the glyphs still scrolls the page.
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    // A touch the browser takes over fires cancel, never up.
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("pointerleave", park);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("pointerleave", park);
    };
  }, [animated, lineKey]);

  // The fallback is real page text, so sentence case, not the canvas's capitals.
  const fallbackLines = lineKey
    .split("\u0000")
    .map((line) => (line.length > 1 ? line[0] + line.slice(1).toLowerCase() : line));
  const fallbackCh = Math.max(...fallbackLines.map((line) => line.length));

  return (
    <div
      ref={wrapRef}
      className={styles.stage}
      // The fallback's type scale, as attributes the stylesheet reads: a style
      // attribute would be reported by the strict CSP twin.
      data-ch={fallbackCh}
      data-lines={fallbackLines.length}
    >
      {/* The real text, always in the DOM, for screen readers, crawlers and no motion. */}
      <Tag className={styles.fallback} data-hidden={animated || undefined}>
        {/* Line by line, but `label` is what a screen reader hears, as one phrase. */}
        {fallbackLines.length > 1 ? (
          <span aria-hidden="true">
            {fallbackLines.map((line, index) => (
              <span key={line + index} className={styles.fallbackLine}>
                {line}
              </span>
            ))}
          </span>
        ) : (
          label
        )}
        {fallbackLines.length > 1 ? <span className="visually-hidden">{label}</span> : null}
      </Tag>

      {/* aria-hidden alone: role="presentation" on top would conflict with it. */}
      {animated ? <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" /> : null}
    </div>
  );
}
