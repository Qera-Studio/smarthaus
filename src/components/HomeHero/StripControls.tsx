"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isRtl } from "@/lib/locale";
import { openPressed, warmPressed } from "@/lib/solution-opening";
import { usePage } from "@/lib/use-page";
import { glideFrames, planGlide, type GlidePlan } from "./glide";

/** How far a press travels before it is a drag rather than a click on a card's link. */
export const DRAG_MIN_PX = 6;

/** A drag let go carries on at the hand's speed over this last stretch (Shivanshu, 2026-12-16). */
export const FLING_WINDOW_MS = 80;

/** How far from the screen's edge a keyboard-focused card is brought to. */
export const REVEAL_GUTTER_PX = 16;

/** The marks' and the strip's speed under a pointer, as a share of their own: a crawl. */
export const HOVER_RATE = 0.08;

/** The strip's pace eases to HOVER_RATE and back, e-fold each this long. */
export const HOVER_EASE_MS = 150;

/** The label's width eases to its new words, e-fold each this long. */
export const LABEL_EASE_MS = 90;

/**
 * The strip's pause button, and the hand on the strip.
 *
 * Pause sets data-paused, the WCAG 2.2.2 stop that hover is not.
 *
 * A drag, a swipe or a sideways trackpad gesture moves the strip's own CSS
 * animation through its currentTime, so there is one source of motion; under
 * reduced motion the strip is a plain scroller. A drag let go glides on
 * (glide.ts), run as one Web Animation over the drift's, not a timer, which
 * fired late on slow phones and flung the strip. The page's scroll leaves the
 * strip alone (Shivanshu, 2026-12-21).
 *
 * data-intro comes off <html> once this row's fade ends, never on unmount:
 * React's development double mount took it off before the opening had played.
 *
 * Hover slows the drift to HOVER_RATE through its own rate, and one label
 * follows the pointer with the words of the card under it, for a mouse only.
 * The browser works out :hover only on pointer moves, so a frame loop hit tests
 * while the pointer is over the strip or the pace is still easing.
 */
export function StripControls({
  className,
  buttonClassName,
  labelClassName,
}: {
  className?: string;
  buttonClassName?: string;
  labelClassName?: string;
}) {
  const [paused, setPaused] = useState(false);
  const { t } = usePage();
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  // The pause button pressed mid-glide stops it; a later fling is a new one.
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
    const label = labelRef.current;
    if (!el || !label) return;
    el.setAttribute("data-hand", "");

    let pointer: { x: number; y: number } | null = null;
    let over = false;
    let said: Element | null = null;
    let words: string[] = [];
    let size = { width: 0, height: 0 };
    let width = 0;
    let lead = 0;
    // The label's two spans, as drawn below: the words that stay, and the ones that roll.
    const kept = label.firstElementChild!;
    const flip = label.lastElementChild!;

    /** Says a card's words: the leading words shared with the last stay, the rest roll over. */
    const say = (next: string[], open: boolean) => {
      const was = open ? words : next.slice(0, 1);
      words = next;
      let same = 0;
      while (same < next.length && next[same] === was[same]) same += 1;
      if (open && same === was.length && same === next.length) return;
      const still = next.slice(0, same).map((word) => `${word} `);
      if (kept.textContent !== still.join("")) kept.textContent = still.join("");
      const now = flip.querySelector("[data-now]")!;
      const rest = next.slice(same).join(" ");
      if (!open) {
        now.textContent = rest;
        return;
      }
      const slot = (now.nextElementSibling ?? now.previousElementSibling)!;
      now.textContent = was.slice(same).join(" ");
      slot.textContent = rest;
      slot.setAttribute("data-now", "");
      now.removeAttribute("data-now");
    };

    const mark = () => {
      const hit = pointer && document.elementFromPoint(pointer.x, pointer.y);
      const inside = Boolean(hit && el.contains(hit));
      // A hand that has dragged off the strip still holds it.
      over = inside || Boolean(pointer && el.hasAttribute("data-dragging"));
      // A gap keeps the last card's words; entered by a gap, the next card's.
      const card = !over
        ? null
        : (inside && hit!.closest("li")) ||
          said ||
          Array.from(el.querySelectorAll("li")).find(
            (li) => li.getBoundingClientRect().right > pointer!.x,
          ) ||
          null;
      if (card === said) return;
      said = card;
      const tag = card?.querySelector("[data-tag]");
      const open = label.hasAttribute("data-on");
      label.toggleAttribute("data-on", Boolean(tag));
      if (!tag) return;
      // The card's own tag is the measure: same type and padding.
      size = tag.getBoundingClientRect();
      if (!open) {
        width = size.width;
        // Half the narrowest label, so its start stands still against the pointer.
        const widths = Array.from(
          el.querySelectorAll("[data-tag]"),
          (it) => it.getBoundingClientRect().width,
        );
        lead = Math.min(...widths) / 2;
      }
      say(tag.textContent!.split(" "), open);
    };

    // Held whole on screen; counted from the page's start side. A script's
    // style property, which no CSP restricts.
    const follow = () => {
      if (!pointer || !said) return;
      const { clientWidth, clientHeight } = document.documentElement;
      const hold = (at: number, room: number) => Math.max(Math.min(at, room), 0);
      const rtl = isRtl(label);
      const x = hold((rtl ? clientWidth - pointer.x : pointer.x) - lead, clientWidth - width);
      const y = hold(pointer.y - size.height / 2, clientHeight - size.height);
      label.style.translate = `${rtl ? -x : x}px ${y}px`;
      label.style.inlineSize = `${width}px`;
    };

    let frame = 0;
    let rate = 1;
    let last: number | null = null;
    const tick = (now: number) => {
      frame = 0;
      mark();
      const [drift] = el.firstElementChild?.getAnimations() ?? [];
      const past = last === null ? 0 : now - last;
      width = size.width + (width - size.width) * Math.exp(-past / LABEL_EASE_MS);
      // Under reduced motion there is no drift, and the width does not ease.
      if (!drift || Math.abs(width - size.width) < 0.5) width = size.width;
      follow();
      const target = over ? HOVER_RATE : 1;
      rate = target + (rate - target) * Math.exp(-past / HOVER_EASE_MS);
      if (Math.abs(rate - target) < 0.005) rate = target;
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
    /**
     * Moves the strip by dx px, right positive. A drag wraps round the pass; a
     * focus reveal clamps, since a wrap would throw the focused card (in the
     * first copy) a whole copy's width off screen.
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
      // Within the current pass: currentTime runs on past one.
      const pass = Math.floor(at / duration) * duration;
      animation.currentTime = wrap
        ? ((next % duration) + duration) % duration
        : pass + Math.min(Math.max(next - pass, 0), duration - 1);
      mark();
      follow();
    };

    let press: {
      id: number;
      x: number;
      last: number;
      trail: { x: number; t: number }[];
    } | null = null;
    let dragged = false;

    // Followed on window: before the threshold there is no pointer capture, and
    // anything over the strip (the consent banner) took the moves.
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
      // Let go, not taken by the browser: right runs the strip back.
      if (event.type === "pointerup" && from && event.timeStamp > from.t)
        speedUp(-(event.clientX - from.x) / (event.timeStamp - from.t));
    };

    const stopFollowing = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    let glide: { plan: GlidePlan; run: Animation; drift: Animation; pass: number } | null = null;

    // The glide's place becomes the drift's: at its end, or on a press, focus or pause.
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

    /** Adds speed in px/ms along the drift (negative runs it back) and glides from there. */
    const speedUp = (pxPerMs: number) => {
      const track = el.firstElementChild;
      const [drift, ...others] = track?.getAnimations() ?? [];
      if (!track || !drift) return;
      // The opening's entrance adds to the drift; the glide would replace it.
      if (others.some((other) => other.playState === "running")) return;
      const pass = Number(drift.effect?.getComputedTiming().duration);
      const msPerPx = pass / (track.getBoundingClientRect().width / 2);
      // Paused (focus or the button), there is no drift to add to.
      const held = drift.playState === "paused" ? 0 : drift.playbackRate;
      const plan = planGlide({
        // A drift with no time yet is at its pass's start: Number(null) is 0.
        at: Number(drift.currentTime),
        base: held,
        extra: pxPerMs * msPerPx,
        drift: held,
      });
      if (!(plan.ms > 0)) return;
      const run = track.animate(glideFrames(plan, pass), { duration: plan.ms, fill: "forwards" });
      // Now, not next frame, so it starts exactly where the drift was.
      run.startTime = document.timeline.currentTime;
      run.onfinish = endGlide;
      glide = { plan, run, drift, pass };
      el.setAttribute("data-gliding", "");
    };

    // The marks' own animation rate, so nothing jumps.
    const marks = el.closest("[data-hero]")?.querySelector<HTMLElement>("[data-hero-brands]");
    const pace = (rate: number) => () => {
      for (const animation of marks?.firstElementChild?.getAnimations() ?? [])
        animation.updatePlaybackRate(rate);
    };
    const slowMarks = pace(HOVER_RATE);
    const freeMarks = pace(1);
    marks?.addEventListener("pointerenter", slowMarks);
    marks?.addEventListener("pointerleave", freeMarks);

    // The opening is over once this row, its last step, has faded in. The
    // keyframes' names are hashed, so matched by their end.
    const row = root.current;
    const onOpened = (event: AnimationEvent) => {
      if (event.target === row && event.animationName.endsWith("hero-in"))
        document.documentElement.removeAttribute("data-intro");
    };
    // On a slow phone it may end before this runs; unremoved, the nav never hides.
    if (row?.getAnimations().some((animation) => animation.playState === "finished"))
      document.documentElement.removeAttribute("data-intro");

    // The click a drag ends with is swallowed; any other opens the card's page.
    const onClick = (event: MouseEvent) => {
      if (!dragged) return openPressed(event, router.push);
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      endGlide();
      // Whole pixels, unlike the pointer's: overwriting would twitch the label.
      pointer ??= { x: event.clientX, y: event.clientY };
      move(-event.deltaX);
    };

    // The browser's own image drag would steal the gesture.
    const onDragStart = (event: DragEvent) => event.preventDefault();

    // A focused card carried off screen: the browser's reveal scrolls the
    // clipped box part way and never undoes it, which opened a gap at the
    // loop's wrap. While animating, the offset goes to the animation instead.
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
    // In the focus event, before the browser's own reveal runs.
    const onFocusIn = () => {
      endGlide();
      settle();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onHover);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("scroll", settle);
    el.addEventListener("click", onClick, true);
    el.addEventListener("pointerover", warmPressed);
    el.addEventListener("focusin", warmPressed);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("dragstart", onDragStart);
    row?.addEventListener("animationend", onOpened);
    return () => {
      cancelAnimationFrame(frame);
      endGlide();
      row?.removeEventListener("animationend", onOpened);
      // No rate to put back: the marks go with the hero.
      marks?.removeEventListener("pointerenter", slowMarks);
      marks?.removeEventListener("pointerleave", freeMarks);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onHover);
      el.removeEventListener("pointerleave", onLeave);
      el.removeAttribute("data-hand");
      label.removeAttribute("data-on");
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("scroll", settle);
      stopFollowing();
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("pointerover", warmPressed);
      el.removeEventListener("focusin", warmPressed);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("dragstart", onDragStart);
    };
  }, [router]);

  return (
    <>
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
      <div ref={labelRef} className={labelClassName} aria-hidden="true" data-strip-label="">
        <span />
        <span>
          <span data-now="" />
          <span />
        </span>
      </div>
    </>
  );
}
