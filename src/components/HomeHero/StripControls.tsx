"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isRtl } from "@/lib/locale";
import { openPressed, warmPressed } from "@/lib/solution-opening";
import { usePage } from "@/lib/use-page";
import { glideFrames, planGlide, type GlidePlan } from "./glide";

/**
 * How far a press has to travel before it is a drag rather than a click on a
 * card's link. Below this the link still opens.
 */
export const DRAG_MIN_PX = 6;

/**
 * A drag let go carries on at the hand's speed over this last stretch of it,
 * and eases off (Shivanshu, 2026-12-16).
 */
export const FLING_WINDOW_MS = 80;

/** How far from the screen's edge a keyboard-focused card is brought to. */
export const REVEAL_GUTTER_PX = 16;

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

/** The label's width eases to its new words, e-fold each this long. */
export const LABEL_EASE_MS = 90;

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
 * speed over its last FLING_WINDOW_MS and eases off. A hand that stopped
 * before it let go leaves the strip where it is. It never jumps: the fling
 * adds speed to where the strip is and how fast it is going, and the speed
 * eases away (glide.ts). The glide is worked out whole as the hand lets go
 * and run by the browser as one animation over the drift's, which takes over
 * where it ends (2026-12-04, after a timer that eased it fired late on slow
 * phones and flung the strip). A flick back stands the drift aside, and it
 * comes back from nothing once the glide has run out. Hover's crawl and the
 * pause button touch only the drift, not this, since it is the visitor's own
 * hand; pressing pause mid-glide stops it, as do a press and keyboard focus.
 * Not while the opening's entrance runs, and not under reduced motion.
 *
 * The page's scroll leaves the strip alone, at every width (Shivanshu,
 * 2026-12-21): it drifts at its own pace whatever the page does. From
 * 2026-11-04 the scroll glided it from lg, run on and back by the page.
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
 * through the drift's own rate, so there is still one source of motion. The
 * pointer is hidden (the stylesheet) and one label takes its place, saying the
 * words of the card under it (Shivanshu, 2026-12-21, in place of a tag to each
 * card, which stopped short of the card's edge, closed there and opened again
 * on the next). It stays open and on the pointer to every edge, and over the
 * gaps, where it keeps the last card's words; only the screen's own edge holds
 * it. The words two labels share at their start ("View") never move: the rest
 * rolls over, and the label's end eases to it. It is for a mouse alone: each
 * card's link keeps its own words, shown under keyboard focus and on a touch
 * screen.
 *
 * The browser works out :hover only when the pointer moves, so a swipe, a
 * drag or the drift that carried the cards under a still pointer left the
 * mark on the card it began on (2026-10-28). So a frame loop runs while the
 * pointer is over the strip, or the pace is still easing: each frame it hit
 * tests the card under the pointer, gives the label its words, moves it to the
 * pointer and steps its width and the pace.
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

    // Whether the pointer is over the strip, by hit test rather than :hover,
    // and the card the label speaks for.
    let pointer: { x: number; y: number } | null = null;
    let over = false;
    let said: Element | null = null;
    // Those words, their size, the width the label has eased to, and how far
    // before the pointer it starts.
    let words: string[] = [];
    let size = { width: 0, height: 0 };
    let width = 0;
    let lead = 0;
    const [kept, flip] = label.children as unknown as [HTMLElement, HTMLElement];

    /**
     * Says a card's words. The whole words the last label and this one share
     * at their start ("View") stay as they are, untouched; only the rest rolls
     * over, in two slots: the new take the one the last but one left. A label
     * that opens has nothing to roll over, so its first word is what may stay.
     */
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
      // The cards' own tags wear the same type and padding, so they are the
      // measure: read as the words change, never in a frame between.
      size = tag.getBoundingClientRect();
      if (!open) {
        width = size.width;
        // Half the narrowest label's width, for them all, so its start stands
        // still against the pointer, which is always inside it (Shivanshu,
        // 2026-12-21).
        const widths = Array.from(
          el.querySelectorAll("[data-tag]"),
          (it) => it.getBoundingClientRect().width,
        );
        lead = Math.min(...widths) / 2;
      }
      say(tag.textContent!.split(" "), open);
    };

    // The label's start a fixed lead before the pointer, so it grows and
    // shrinks at its end alone, and its middle on the pointer's height; held
    // whole on the screen at the screen's edges. Counted from the side the
    // page starts at. A script's style property, which no CSP restricts.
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

    // The frame loop, and the pace it eases the drift to.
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

    // A fling in progress.
    let glide: { plan: GlidePlan; run: Animation; drift: Animation; pass: number } | null = null;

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
     * it back), and glides it off from where the drift has it. Never over a
     * glide: the press that let go ended any.
     */
    const speedUp = (pxPerMs: number) => {
      const track = el.firstElementChild;
      const [drift, ...others] = track?.getAnimations() ?? [];
      if (!track || !drift) return;
      // The opening's entrance adds to the drift; the glide would replace it.
      if (others.some((other) => other.playState === "running")) return;
      const pass = Number(drift.effect?.getComputedTiming().duration);
      const msPerPx = pass / (track.getBoundingClientRect().width / 2);
      // Held by focus or the pause button, there is no drift to add to;
      // under a pointer, only its crawl.
      const held = drift.playState === "paused" ? 0 : drift.playbackRate;
      const plan = planGlide({
        // A drift with no time yet is at its pass's start: Number(null) is 0.
        at: Number(drift.currentTime),
        base: held,
        extra: pxPerMs * msPerPx,
        drift: held,
      });
      // Too little to glide: the drift carries on from where it is.
      if (!(plan.ms > 0)) return;
      const run = track.animate(glideFrames(plan, pass), { duration: plan.ms, fill: "forwards" });
      // Started now, not at the next frame, so it picks up exactly where the
      // drift was.
      run.startTime = document.timeline.currentTime;
      run.onfinish = endGlide;
      glide = { plan, run, drift, pass };
      el.setAttribute("data-gliding", "");
    };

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
    // On a slow phone it can be over before this runs, its end unheard, and
    // each piece holds its end until data-intro goes: the nav would never hide.
    if (row?.getAnimations().some((animation) => animation.playState === "finished"))
      document.documentElement.removeAttribute("data-intro");

    // A drag ends on a card's link; the click it produces is not a click. Any
    // other opens the card's page out of its picture.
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
      // A wheel's place is in whole pixels, the pointer's own may not be: the
      // label, already there, would twitch by the difference.
      pointer ??= { x: event.clientX, y: event.clientY };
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
    // The strip's own scroll listener catches whatever it scrolls anyway.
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
