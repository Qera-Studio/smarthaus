"use client";

import { useEffect, useRef, useState } from "react";
import { usePage } from "@/lib/use-page";
import {
  glideFrames,
  planGlide,
  GLIDE_TAU_MS,
  SCROLL_SPEED,
  type GlidePlan,
  type GlideState,
} from "./glide";

/**
 * How far a press has to travel before it is a drag rather than a click on a
 * card's link. Below this the link still opens.
 */
export const DRAG_MIN_PX = 6;

/**
 * A drag let go carries on at the hand's speed over this last stretch of it,
 * and eases off as a scroll's glide does (Shivanshu, 2026-12-16).
 */
export const FLING_WINDOW_MS = 80;

/** How far from the screen's edge a keyboard-focused card is brought to. */
export const REVEAL_GUTTER_PX = 16;

/** From lg, $bp-lg, as NavShell asks it. */
const WIDE = "(min-width: 1024px)";

/**
 * How fast the makers' marks and the strip run while a pointer is over them,
 * as a share of their own speed: a crawl, not a stop (Shivanshu, 2026-11-14
 * for the marks, 2026-12-13 for the strip).
 */
export const HOVER_RATE = 0.08;

/**
 * The strip's pace eases to HOVER_RATE and back rather than braking: what is
 * left of the change falls e-fold each this long, nineteen twentieths of it
 * within 450ms.
 */
export const HOVER_EASE_MS = 150;

/** How near a card's edge the tag that follows the pointer may come. */
export const TAG_INSET_PX = 12;

/**
 * The strip's pause button, above it, and the hand on the strip itself.
 *
 * Pause sets data-paused on the strip, which the stylesheet stops it on: the
 * WCAG 2.2.2 stop that hover is not.
 *
 * Drag and swipe (2026-10-28): a mouse or finger dragged sideways, or a
 * trackpad swiped sideways, moves the strip with it. While the strip drifts
 * this is its own CSS animation, moved through the Web Animations API, so
 * there is still one source of motion: the drag sets the animation's
 * currentTime by the distance moved, wrapped into one pass (the two copies
 * are identical, so a whole pass either way is the same picture), and
 * data-dragging holds it still under the hand. Under reduced motion there is
 * no animation and the strip is a plain scroller, so the drag scrolls it. A
 * vertical trackpad swipe is left to the page.
 *
 * Momentum (Shivanshu, 2026-12-16): a drag let go carries on at the hand's
 * speed over its last FLING_WINDOW_MS and eases off, the scroll's glide below
 * with the hand's speed in place of the scroll's. A hand that stopped before
 * it let go leaves the strip where it is.
 *
 * Scroll (Shivanshu, 2026-11-04): from lg, while any of the strip is on
 * screen, the page's scroll glides it, with no limit either way: SCROLL_SPEED
 * pixels of strip per pixel of page, whatever the pace of the scroll. Below lg
 * the page's scroll leaves it alone, and it drifts and swipes (Shivanshu,
 * 2026-12-12, which took out the slower phone speed of 2026-11-27). It never
 * jumps: each scroll adds speed to where the strip is and how fast it is
 * going, and the speed eases away (glide.ts). The glide is
 * worked out whole when the scroll comes and run by the browser as one
 * animation over the drift's, which takes over where it ends (2026-12-04,
 * after a timer that eased it fired late on slow phones and flung the strip).
 * Going up, the drift stands aside and comes back from nothing once the
 * scroll has run out. Hover's crawl and the pause button touch only the
 * drift, not this, since the scroll is the visitor's own hand; pressing pause
 * mid-glide stops it. Not under keyboard focus in the strip, where the browser's scroll
 * to a focused card would carry it away, not under a drag, not while the
 * opening's entrance runs, and not under reduced motion.
 *
 * The opening: the splash boot script sets data-intro on <html> on every full
 * load, and the hero's opening plays only while it is there. It is taken off
 * once this row's fade has ended, the opening's last step, so a soft navigation
 * back finds the hero at rest. Not on unmount: in development React mounts,
 * unmounts and mounts again at once, and that took it off before anything
 * but the title had started (found 2026-11-02).
 *
 * Hover (Shivanshu, 2026-12-13, in place of a stop and an overlay): a mouse
 * over the strip slows its drift to HOVER_RATE, easing there and back,
 * through the drift's own rate, so there is still one source of motion. Over
 * a card the pointer is hidden (the stylesheet) and the card's tag, its link's
 * words, takes its place, kept a little inside the card's edges.
 *
 * The browser works out :hover only when the pointer moves, so a swipe, a
 * drag or the drift that carried the cards under a still pointer left the
 * mark on the card it began on (2026-10-28). So a frame loop runs while the
 * pointer is over the strip, or the pace is still easing: each frame it hit
 * tests the card under the pointer, marks it data-hover (the stylesheet shows
 * its tag by that once data-hand is set), moves the tag to the pointer and
 * steps the pace.
 */
export function StripControls({
  className,
  buttonClassName,
}: {
  className?: string;
  buttonClassName?: string;
}) {
  const [paused, setPaused] = useState(false);
  const { t } = usePage();
  const root = useRef<HTMLDivElement>(null);
  // The pause button pressed mid-glide stops it; a later scroll is a new one.
  const stopGlide = useRef(() => {});

  const strip = () =>
    root.current?.closest("[data-hero]")?.querySelector<HTMLElement>("[data-hero-strip]") ?? null;

  function togglePause() {
    const next = !paused;
    stopGlide.current();
    setPaused(next);
    strip()?.toggleAttribute("data-paused", next);
  }

  useEffect(() => {
    const el = strip();
    if (!el) return;
    el.setAttribute("data-hand", "");

    // The card under the pointer, by hit test rather than :hover, and
    // whether the pointer is over the strip at all.
    let pointer: { x: number; y: number } | null = null;
    let hovered: Element | null = null;
    let over = false;
    // Where the hovered card's tag sits untranslated, from the card's corner,
    // and its size: measured as the card is marked, so the stylesheet alone
    // says where the tag rests, in either direction.
    let rest: { x: number; y: number; width: number; height: number } | null = null;
    const tagOf = (card: Element | null) => card?.querySelector<HTMLElement>("[data-tag]") ?? null;

    const mark = () => {
      const hit = pointer ? document.elementFromPoint(pointer.x, pointer.y) : null;
      over = Boolean(hit && el.contains(hit));
      const card = over ? hit!.closest("li") : null;
      const next = card && el.contains(card) ? card : null;
      if (next === hovered) return;
      // The card left keeps its tag where the pointer had it while it fades
      // out. Sent back to its rest in the same moment, it showed at the
      // card's foot for the length of the fade (Shivanshu, 2026-12-14).
      // onFaded puts it back once it is gone.
      hovered?.removeAttribute("data-hover");
      next?.setAttribute("data-hover", "");
      hovered = next;
      const tag = tagOf(next);
      if (!next || !tag) {
        rest = null;
        return;
      }
      // Measured at its rest: a tag still fading from the last visit keeps
      // that visit's translate, and follow() sets this one's in this frame.
      tag.style.removeProperty("translate");
      const from = next.getBoundingClientRect();
      const box = tag.getBoundingClientRect();
      rest = {
        x: box.left - from.left,
        y: box.top - from.top,
        width: box.width,
        height: box.height,
      };
    };

    // The hovered card's tag, centred on the pointer and kept TAG_INSET_PX
    // inside the card. A translate, which no CSP restricts from a script.
    const follow = () => {
      const tag = tagOf(hovered);
      if (!tag || !rest || !pointer || !hovered) return;
      const card = hovered.getBoundingClientRect();
      const clamp = (at: number, room: number) =>
        Math.min(Math.max(at, TAG_INSET_PX), room - TAG_INSET_PX);
      const x = clamp(pointer.x - card.left - rest.width / 2, card.width - rest.width);
      const y = clamp(pointer.y - card.top - rest.height / 2, card.height - rest.height);
      tag.style.translate = `${x - rest.x}px ${y - rest.y}px`;
    };

    // The frame loop, and the pace it eases the drift to.
    let frame = 0;
    let rate = 1;
    let last: number | null = null;
    const tick = (now: number) => {
      frame = 0;
      mark();
      follow();
      const target = over ? HOVER_RATE : 1;
      if (last !== null) rate = target + (rate - target) * Math.exp(-(now - last) / HOVER_EASE_MS);
      if (Math.abs(rate - target) < 0.005) rate = target;
      const [drift] = el.firstElementChild?.getAnimations() ?? [];
      if (drift && drift.playbackRate !== rate) drift.updatePlaybackRate(rate);
      last = pointer || rate !== target ? now : null;
      if (last !== null) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const point = (event: MouseEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
      mark();
      follow();
      wake();
    };
    const onHover = (event: PointerEvent) => {
      if (event.pointerType !== "touch") point(event);
    };
    const onLeave = () => {
      pointer = null;
      mark();
      wake();
    };
    // A tag that has faded out goes back to its rest, where keyboard focus
    // centres it, unless the pointer is over its card again. A fade cut short
    // counts too: a card the glide carries under the pointer for a frame is
    // let go before its tag has begun to show, and a fade reversed where it
    // began is cancelled, not ended, which left the tag off its rest (PR #92's
    // CI, 2026-12-18).
    const onFaded = (event: TransitionEvent) => {
      const tag = event.target as HTMLElement;
      if (event.propertyName !== "opacity" || !tag.hasAttribute("data-tag")) return;
      if (tag.closest("li") !== hovered) tag.style.removeProperty("translate");
    };

    /**
     * Move the strip by dx pixels: right is positive, as the hand moves.
     *
     * A drag wraps round the pass, since the two copies make it the same
     * picture. A reveal of a focused card clamps instead: the focused link
     * is in the first copy, and a wrap would hand its place to the inert
     * second copy and throw it a whole copy's width off screen.
     */
    const move = (dx: number, wrap = true) => {
      const track = el.firstElementChild as HTMLElement | null;
      const [animation] = track?.getAnimations() ?? [];
      if (!animation || !track) {
        el.scrollLeft -= dx;
        mark();
        follow();
        return;
      }
      const duration = Number(animation.effect?.getComputedTiming().duration);
      // One pass carries the strip one copy's width, half the track.
      const msPerPx = duration / (track.getBoundingClientRect().width / 2);
      const at = Number(animation.currentTime ?? 0);
      const next = at - dx * msPerPx;
      // The clamp holds within the pass the strip is in: currentTime runs on
      // past one pass after a minute on the page.
      const pass = Math.floor(at / duration) * duration;
      animation.currentTime = wrap
        ? ((next % duration) + duration) % duration
        : pass + Math.min(Math.max(next - pass, 0), duration - 1);
      mark();
      follow();
    };

    // The press, and where the hand was over the last FLING_WINDOW_MS.
    let press: {
      id: number;
      x: number;
      last: number;
      trail: { x: number; t: number }[];
    } | null = null;
    let dragged = false;

    // Moves and the release are followed on window for the length of a
    // press, not on the strip: before the drag threshold there is no pointer
    // capture, and a press that crossed anything over the strip (the consent
    // banner, found 2026-10-28) lost every move to it and never dragged.
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      endGlide();
      press = { id: event.pointerId, x: event.clientX, last: event.clientX, trail: [] };
      dragged = false;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const onMove = (event: PointerEvent) => {
      if (!press || press.id !== event.pointerId) return;
      if (!dragged) {
        if (Math.abs(event.clientX - press.x) < DRAG_MIN_PX) return;
        dragged = true;
        el.setAttribute("data-dragging", "");
        el.setPointerCapture?.(event.pointerId);
      }
      if (event.pointerType !== "touch") pointer = { x: event.clientX, y: event.clientY };
      move(event.clientX - press.last);
      press.last = event.clientX;
      press.trail = press.trail.filter((at) => event.timeStamp - at.t <= FLING_WINDOW_MS);
      press.trail.push({ x: event.clientX, t: event.timeStamp });
    };

    const onUp = (event: PointerEvent) => {
      if (!press || press.id !== event.pointerId) return;
      const [from] = press.trail.filter((at) => event.timeStamp - at.t <= FLING_WINDOW_MS);
      press = null;
      el.removeAttribute("data-dragging");
      stopFollowing();
      // Let go, not taken by the browser: the hand's speed, right positive,
      // which runs the strip back along its drift.
      if (event.type === "pointerup" && from && event.timeStamp > from.t)
        speedUp(-(event.clientX - from.x) / (event.timeStamp - from.t));
    };

    const stopFollowing = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    // The page's scroll, listened to only while the strip is on screen, and
    // passive, so it never holds the scroll up.
    let lastY = window.scrollY;
    let glide: {
      plan: GlidePlan;
      run: Animation;
      drift: Animation;
      pass: number;
      msPerPx: number;
    } | null = null;

    // Where the glide has got to becomes the drift's place, and the glide
    // goes: at its end, or at once for a press, focus or the pause button.
    const endGlide = () => {
      if (!glide) return;
      const { plan, run, drift, pass } = glide;
      glide = null;
      const { at } = plan.state(Math.min(Number(run.currentTime ?? 0), plan.ms));
      drift.currentTime = ((at % pass) + pass) % pass;
      run.cancel();
      el.removeAttribute("data-gliding");
    };
    stopGlide.current = endGlide;

    /**
     * Adds speed to the strip, in pixels a ms along its drift (negative runs
     * it back), and glides it off: from where a glide in progress has got to
     * and how fast it is going, or from the drift.
     */
    const speedUp = (pxPerMs: number) => {
      const track = el.firstElementChild;
      const [drift, ...others] = track?.getAnimations() ?? [];
      if (!track || !drift) return;
      // The opening's entrance adds to the drift; the glide would replace it.
      if (others.some((other) => other !== glide?.run && other.playState === "running")) return;
      const pass = Number(drift.effect?.getComputedTiming().duration);
      const wrap = (at: number) => ((at % pass) + pass) % pass;
      let start: GlideState;
      let msPerPx: number;
      if (glide) {
        start = glide.plan.state(Math.min(Number(glide.run.currentTime ?? 0), glide.plan.ms));
        msPerPx = glide.msPerPx;
        glide.run.cancel();
        glide = null;
      } else {
        msPerPx = pass / (track.getBoundingClientRect().width / 2);
        // Held by focus or the pause button, there is no drift to add to;
        // under a pointer, only its crawl.
        const held = drift.playState === "paused" ? 0 : drift.playbackRate;
        start = { at: Number(drift.currentTime ?? 0), base: held, extra: 0, drift: held };
      }
      const plan = planGlide({ ...start, extra: start.extra + pxPerMs * msPerPx });
      if (!(plan.ms > 0)) {
        // Too little to glide: the drift carries on from here.
        drift.currentTime = wrap(start.at);
        el.removeAttribute("data-gliding");
        return;
      }
      const run = track.animate(glideFrames(plan, pass), { duration: plan.ms, fill: "forwards" });
      // Started now, not at the next frame, so it picks up exactly where the
      // last one was.
      run.startTime = document.timeline.currentTime;
      run.onfinish = endGlide;
      glide = { plan, run, drift, pass, msPerPx };
      el.setAttribute("data-gliding", "");
    };

    const onScroll = () => {
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;
      if (!dy || !window.matchMedia(WIDE).matches) return;
      if (el.firstElementChild?.matches(":focus-within") || el.hasAttribute("data-dragging"))
        return;
      // The speed a pixel of page adds, which, spent as the glide eases, runs
      // the strip SCROLL_SPEED pixels in all.
      speedUp((dy * SCROLL_SPEED) / GLIDE_TAU_MS);
    };
    const visible = new IntersectionObserver((entries) => {
      lastY = window.scrollY;
      if (entries.some((entry) => entry.isIntersecting))
        window.addEventListener("scroll", onScroll, { passive: true });
      else window.removeEventListener("scroll", onScroll);
    });
    visible.observe(el);

    // The marks slow under a pointer and pick up as it leaves. The rate of
    // the CSS animation itself, so nothing jumps; under reduced motion there
    // is no animation and this does nothing.
    const marks = el.closest("[data-hero]")?.querySelector<HTMLElement>("[data-hero-brands]");
    const pace = (rate: number) => () => {
      for (const animation of marks?.firstElementChild?.getAnimations() ?? [])
        animation.updatePlaybackRate(rate);
    };
    const slowMarks = pace(HOVER_RATE);
    const freeMarks = pace(1);
    marks?.addEventListener("pointerenter", slowMarks);
    marks?.addEventListener("pointerleave", freeMarks);

    // The opening is over once this row, among the last to start and the
    // longest, has faded in (the keyframes' names are hashed, so by the end).
    const row = root.current;
    const onOpened = (event: AnimationEvent) => {
      if (event.target === row && event.animationName.endsWith("hero-in"))
        document.documentElement.removeAttribute("data-intro");
    };

    // A drag ends on a card's link; the click it produces is not a click.
    const onClick = (event: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      endGlide();
      pointer = { x: event.clientX, y: event.clientY };
      move(-event.deltaX);
    };

    // The browser's own image drag would steal the gesture.
    const onDragStart = (event: DragEvent) => event.preventDefault();

    // Keyboard focus on a card the strip has carried off screen. The browser
    // reveals it by scrolling the strip's clipped box, which it did only part
    // of the way (3px of a card showing, measured 2026-10-28) and never undid,
    // so the offset sat on top of the drift and opened a blank gap past the
    // second copy when the loop wrapped. While the strip animates, the offset
    // is handed to the animation instead (the same picture, scrollLeft back to
    // 0), and the focused card is brought fully into view, a gutter from the
    // edge. Under reduced motion the strip is a real scroller and the
    // browser's own reveal is right.
    const settle = () => {
      const track = el.firstElementChild as HTMLElement | null;
      if (!track?.getAnimations().length) return;
      if (el.scrollLeft !== 0) {
        move(-el.scrollLeft, false);
        el.scrollLeft = 0;
      }
      const card = document.activeElement?.closest("li");
      if (!card || !track.contains(card)) return;
      const view = el.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const start = view.left + REVEAL_GUTTER_PX;
      const end = view.right - REVEAL_GUTTER_PX;
      // Too wide for the gap between the gutters: its start edge wins.
      if (box.left < start || box.width > end - start) move(start - box.left, false);
      else if (box.right > end) move(end - box.right, false);
    };
    // In the focus event itself: the browser scrolls a focused element into
    // view only after the event's handlers have run, so a card already put on
    // screen here gives it nothing to scroll, and nothing is left to settle.
    // The scroll listener catches whatever it scrolls anyway.
    const onFocusIn = () => {
      endGlide();
      settle();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onHover);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("transitionend", onFaded);
    el.addEventListener("transitioncancel", onFaded);
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("scroll", settle);
    el.addEventListener("click", onClick, true);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("dragstart", onDragStart);
    row?.addEventListener("animationend", onOpened);
    return () => {
      visible.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      endGlide();
      row?.removeEventListener("animationend", onOpened);
      // No rate to put back: the marks go with the hero.
      marks?.removeEventListener("pointerenter", slowMarks);
      marks?.removeEventListener("pointerleave", freeMarks);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onHover);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("transitionend", onFaded);
      el.removeEventListener("transitioncancel", onFaded);
      el.removeAttribute("data-hand");
      hovered?.removeAttribute("data-hover");
      tagOf(hovered)?.style.removeProperty("translate");
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("scroll", settle);
      stopFollowing();
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("dragstart", onDragStart);
    };
  }, []);

  return (
    <div ref={root} className={className}>
      <button
        type="button"
        className={buttonClassName}
        aria-label={t.pauseImages}
        aria-pressed={paused}
        data-pause
        onClick={togglePause}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
          {paused ? <path d="M8 5v14l11-7z" /> : <path d="M6 5h4v14H6zm8 0h4v14h-4z" />}
        </svg>
      </button>
    </div>
  );
}
