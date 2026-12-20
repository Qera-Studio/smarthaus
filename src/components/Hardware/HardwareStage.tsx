"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import type { HardwareItem } from "../../sanity/types";
import { Button } from "../Button";
import styles from "./Hardware.module.scss";
import { isRtl } from "@/lib/locale";
import { latestEntry } from "@/lib/observer";
import { altFor } from "@/lib/picture-alt";
import { usePage } from "@/lib/use-page";

type Props = {
  items: readonly HardwareItem[];
};

/**
 * How far a finger has to travel sideways before a swipe counts. Below this,
 * and on any gesture more vertical than horizontal, it was a tap or a scroll.
 */
export const SWIPE_MIN_PX = 40;

/**
 * Sideways wheel travel, summed over one gesture, that steps a slide. A
 * trackpad swipe reports dozens of small deltas, so it is the running total
 * that counts, not any single event.
 */
export const WHEEL_STEP_PX = 40;

/**
 * How long the wheel has to go quiet before a new gesture can step again. A
 * trackpad keeps firing momentum events after the fingers lift; each one
 * restarts this wait, so one swipe moves one slide however long it coasts.
 */
export const WHEEL_QUIET_MS = 200;

/**
 * A new swipe can start before the last one's coast has gone quiet: a second
 * flick lands mid-coast, macOS stops the momentum and the fresh deltas run on
 * in the same stream, so the quiet wait alone swallowed every quick re-swipe.
 * Momentum only ever decays, so once the deltas have fallen to half their
 * peak, a climb of this much over their low is fresh fingers on the pad.
 */
export const WHEEL_RISE_PX = 8;

/**
 * A vertical carousel: the bar of icons and names is an ARIA tablist, the slides stack in
 * one grid cell, and a switch pushes one slide out while the next comes in:
 * next rises from below as the outgoing one leaves upward, previous is the
 * reverse. Both move on one curve, so the travel reads as one deliberate
 * vertical motion rather than a cover.
 *
 * ## Navigation is horizontal, motion is vertical
 *
 * The arrow buttons at either end of the bar and a sideways swipe on the
 * stage both step through the slides: left or a rightward swipe is previous,
 * right or a leftward swipe is next, the way a phone reader expects. What they
 * trigger is still the vertical push above. The swipe is read from pointer
 * events for touch and pen only (a mouse drag on the image would start the
 * browser's own image drag instead), and the stage's `touch-action: pan-y`
 * leaves vertical scrolling to the page.
 *
 * A trackpad's two-finger swipe arrives as wheel events instead, and left
 * alone the browser reads a sideways one as back or forward and leaves the
 * page. So the carousel takes sideways wheel gestures for itself: it cancels
 * them and steps one slide per gesture. Vertical wheel is untouched, so the
 * page still scrolls over it. iOS Safari's edge swipe is the browser's own
 * and no page can cancel it.
 *
 * ## The timer is a CSS animation
 *
 * Back on 2026-12-14 (Shivanshu; removed 2026-12-12): a line under the
 * current tab's icon and name fills from the start edge over
 * `--hardware-interval` (5s), and each turn of it, `animationiteration`, moves
 * to the next slide. A loop rather than one run that ends: it is the resting
 * state of a carousel that moves by itself, not an entrance that finishes.
 * Only the current tab shows its name; the others are icons. No setInterval:
 * holding it is `animation-play-state: paused`, set by the pause button or an
 * off-screen section here and by keyboard focus in the stylesheet. The line
 * is keyed on the slide, so each slide gets a fresh run. The pause button is
 * what makes a carousel that moves by itself allowed (WCAG 2.2.2). It never
 * moves focus, and nothing in it is a live region, so a screen reader is not
 * read a new slide every 5s.
 *
 * ## prefers-reduced-motion is gated in JS, not only in CSS
 *
 * _reset.scss collapses every animation to 0.01ms, which would end the line
 * at once and advance forever. So the timer and its pause button exist only
 * after mount, and only when the query is not set. The tabs still work under
 * reduced motion; the slides simply switch without travelling.
 *
 * ## Roving tabindex, automatic activation
 *
 * Same tablist handling as Hero/ServiceTabs.tsx, restated rather than
 * imported (that file lives in the Hero's chunk). Unlike the Hero, arrowing
 * switches the slide immediately: switching is cheap here.
 */
// Centres the selected tab in the strip.
function centre(strip: HTMLElement | null) {
  const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!strip || !tab) return;
  const s = strip.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  const left = strip.scrollLeft + (t.left - s.left) - (s.width - t.width) / 2;
  // A JS smooth scroll ignores the reduced-motion reset, so gate it here.
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  strip.scrollTo({ left, behavior: still ? "auto" : "smooth" });
}

export function HardwareStage({ items }: Props) {
  const [active, setActive] = useState(0);
  const { locale, t } = usePage();
  const [leaving, setLeaving] = useState<number | null>(null);
  // No direction until the visitor changes slide, so the first slide is
  // simply there on load. It used to rise from below once on every load,
  // unseen below the fold, and a jump down the page while it rose let
  // WebKit's scroll anchoring follow it and move the page (2026-12-12).
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const [autoplay, setAutoplay] = useState(false);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  // The latest step, for the wheel listener below, which is attached once.
  const stepRef = useRef<(delta: 1 | -1) => void>(() => {});

  // Keep the selected tab in view inside the strip, which scrolls sideways on
  // a phone once the arrows take their share of the bar. Only the strip's own
  // scrollLeft moves: scrollIntoView would also scroll the page under the
  // visitor, who asked only for the next slide.
  useEffect(() => centre(tabs.current), [active]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setAutoplay(!reduced.matches);
    sync();
    reduced.addEventListener("change", sync);
    const io = new IntersectionObserver(
      (entries) => setInView(latestEntry(entries)?.isIntersecting ?? false),
      { threshold: 0.4 },
    );
    if (root.current) io.observe(root.current);
    return () => {
      reduced.removeEventListener("change", sync);
      io.disconnect();
    };
  }, []);

  // A native listener, not onWheel: React attaches wheel listeners as
  // passive, and a passive listener cannot cancel the browser's navigation.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let travel = 0;
    let spent = false;
    // Since the last step: the largest sideways delta, and the smallest after it.
    let peak = 0;
    let low = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // The tab strip scrolls sideways when the bar is too narrow for it;
      // there the gesture is the strip's to scroll.
      const strip = tabs.current;
      if (strip?.contains(event.target as Node) && strip.scrollWidth > strip.clientWidth) return;
      event.preventDefault();
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        travel = 0;
        spent = false;
      }, WHEEL_QUIET_MS);
      const size = Math.abs(event.deltaX);
      if (spent) {
        // Still speeding up after the step: the same swipe.
        if (size > peak) {
          peak = low = size;
          return;
        }
        low = Math.min(low, size);
        if (low > peak / 2 || size < low + WHEEL_RISE_PX) return;
        spent = false;
        travel = 0;
      }
      travel += event.deltaX;
      if (Math.abs(travel) < WHEEL_STEP_PX) return;
      spent = true;
      peak = low = size;
      // Fingers moving left scroll content right: positive deltaX is next,
      // and previous in Arabic, where the tabs run leftwards.
      stepRef.current(travel > 0 !== isRtl(el) ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(quiet);
    };
  }, []);

  const select = (index: number, dir?: "next" | "prev") => {
    const next = (index + items.length) % items.length;
    if (next === active) return;
    setDirection(dir ?? (next > active ? "next" : "prev"));
    setLeaving(active);
    setActive(next);
  };

  // One step either way, wrapping. The direction is explicit so the last
  // slide's "next" still rises from below as it wraps to the first.
  const step = (delta: 1 | -1) => select(active + delta, delta > 0 ? "next" : "prev");
  useEffect(() => {
    stepRef.current = step;
  });

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse") return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy)) return;
    // Finger moving left pulls the next slide in, as on any phone; in
    // Arabic the next is to the left, so a finger moving right brings it.
    step(dx < 0 !== isRtl(root.current) ? 1 : -1);
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const focusTab = (i: number) => {
      const tabs = bar.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      tabs?.[i]?.focus();
    };
    // Left and right swap in Arabic, where the next tab is to the left
    // (WAI-ARIA's tabs pattern); up and down do not.
    const rtl = isRtl(bar.current);
    const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
    const previousKey = rtl ? "ArrowRight" : "ArrowLeft";
    let target: number | null = null;
    switch (event.key) {
      case nextKey:
      case "ArrowDown":
        target = (index + 1) % items.length;
        break;
      case previousKey:
      case "ArrowUp":
        target = (index - 1 + items.length) % items.length;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    focusTab(target);
    select(target);
  };

  const running = autoplay && inView && !paused;

  return (
    <div ref={root} className={styles.stageRoot} data-direction={direction ?? undefined}>
      <div ref={bar} className={styles.bar}>
        {/* The tab pill: the glass round the strip, which scrolls on a
            phone. */}
        <div className={styles.tabPill}>
          <div ref={tabs} role="tablist" aria-label={t.hardware.tabs} className={styles.tabs}>
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`hardware-tab-${item.id}`}
                aria-controls={`hardware-panel-${item.id}`}
                aria-selected={i === active}
                // The slide's name alone: unlabelled, the icon's alt would
                // join it.
                aria-label={item.title}
                tabIndex={i === active ? 0 : -1}
                className={styles.tab}
                onClick={() => select(i)}
                onKeyDown={(event) => onKeyDown(event, i)}
              >
                {/* A 16px SVG: next/image would only wrap it in a loader it cannot use.
                    Lazy, as every picture here is: React preloads an eager
                    <img> in the head, and this section is far down the page. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/hero/hardware/icons/${item.icon}`}
                  alt={altFor(item.icon, locale)}
                  width={16}
                  height={16}
                  loading="lazy"
                />
                <span>{item.title}</span>
                {autoplay && i === active ? (
                  <span
                    key={active}
                    className={styles.progress}
                    data-running={running}
                    aria-hidden="true"
                    onAnimationIteration={() => step(1)}
                  />
                ) : null}
              </button>
            ))}
          </div>
        </div>

        {/* Outside the tablist: these are plain buttons that step, not tabs,
            so they sit in the tab order on their own rather than in the
            tablist's roving one. */}
        <button
          type="button"
          className={styles.arrow}
          data-edge="start"
          aria-label={t.hardware.previous}
          onClick={() => step(-1)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor">
            <path d="M15.4 6.4 14 5l-7 7 7 7 1.4-1.4L9.8 12z" />
          </svg>
        </button>

        <button
          type="button"
          className={styles.arrow}
          data-edge="end"
          aria-label={t.hardware.next}
          onClick={() => step(1)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor">
            <path d="M8.6 17.6 10 19l7-7-7-7-1.4 1.4 5.6 5.6z" />
          </svg>
        </button>

        {autoplay ? (
          <button
            type="button"
            className={styles.pause}
            aria-label={t.hardware.pause}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {/* Both glyphs ship; the stylesheet shows the one that names the
                state the carousel is in, which includes a keyboard pause the
                component never hears about. aria-pressed stays the
                reader's own toggle. */}
            <svg
              className={styles.glyphPause}
              viewBox="0 0 24 24"
              width="24"
              height="24"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            </svg>
            <svg
              className={styles.glyphPlay}
              viewBox="0 0 24 24"
              width="24"
              height="24"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>
        ) : null}
      </div>

      <div
        className={styles.stage}
        // One dark ground to the bar passing over it: the pictures in it slide.
        data-nav-dark
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        // The browser took the gesture (a vertical scroll): not a swipe.
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        {items.map((item, i) => (
          <div
            key={item.id}
            id={`hardware-panel-${item.id}`}
            role="tabpanel"
            aria-labelledby={`hardware-tab-${item.id}`}
            className={styles.slide}
            data-state={i === active ? "active" : i === leaving ? "leaving" : undefined}
            // The outgoing slide is still painted while it is covered, but it
            // is no longer any tab's panel.
            aria-hidden={i === leaving ? true : undefined}
            // Both slides animate now and end together; the incoming one's end
            // is the one that releases the outgoing slide.
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && i === active) setLeaving(null);
            }}
          >
            <div className={styles.copy}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.icon}
                src={`/hero/hardware/icons/${item.icon}`}
                alt={altFor(item.icon, locale)}
                width={40}
                height={40}
                loading="lazy"
              />
              <h3 className={styles.title}>{item.title}</h3>
              <p className={styles.body}>{item.description}</p>
              {/* Under the description, at the foot of the column with it. A
                  hidden slide is visibility: hidden, so its link is out of
                  the tab order with the rest of it. */}
              {item.href && (
                <div className={styles.cta}>
                  <Button href={item.href} size="sm">
                    {item.cta}
                  </Button>
                </div>
              )}
            </div>
            <div className={styles.frame}>
              <Image
                src={item.image.src}
                alt={item.image.alt}
                width={item.image.width}
                height={item.image.height}
                sizes="(min-width: 1440px) 720px, (min-width: 1024px) 50vw, 100vw"
                className={styles.image}
                // Every slide loads as the section nears. The first was eager,
                // which put it in the homepage's head as a preload competing
                // with the hero's (2026-12-04); the browser's lazy margin
                // still has it before the section is on screen.
                loading="lazy"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
