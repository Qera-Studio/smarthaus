"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import styles from "./Hardware.module.scss";
import { latestEntry } from "@/lib/observer";
import { openPressed, warmPressed } from "@/lib/solution-opening";
import { usePage } from "@/lib/use-page";

/** How near the rows come, a screen either way, before every picture loads. */
export const NEAR_MARGIN = "100% 0px";

/** How much of the rows has to be on screen for them to take turns. */
export const IN_VIEW = 0.4;

/** What ends a press. A link dragged away sends no pointerup, nor in WebKit a cancel. */
const RELEASES = ["pointerup", "pointercancel", "dragstart"] as const;

/** The width from which the picture stands beside the list ($bp-lg). */
const BESIDE = "(min-width: 1024px)";

/**
 * The hardware's rows are `<details name="hardware">`, so the browser opens
 * them, one at a time, by pointer and by keyboard, and without this script.
 * This adds:
 *
 * - **The turns** (Shivanshu, 2026-12-21, back after a day without): the next
 *   row opens every 4s, looping. The timer is a CSS animation, the line along
 *   the open row's top filling from the start edge, and each turn of it
 *   (`animationiteration`) opens the next. It holds off screen, while the list
 *   is pressed and under keyboard focus (the stylesheet's :focus-visible), the
 *   pause button stops it (WCAG 2.2.2), a press on a row ends it for good, and
 *   under reduced motion it never starts. Nothing is announced: a screen
 *   reader is not read a new row every 4s.
 * - **The way the new picture slides.** `data-from` says whether the row
 *   opening is below the open one or above it, and the stylesheet slides the
 *   new picture in from below or from above by it. Set before the row
 *   opens: a step later, the new picture started after the rest of the
 *   change.
 * - **One row always open**, so there is always a picture: a press on the open
 *   row would shut it, and is let go.
 * - **The pressed row stays under the finger.** Below lg the open row holds its
 *   picture, and one folding above the pressed row carried it up by that much,
 *   off the top of the screen. So that row shuts at once (`data-snap`) and the
 *   page moves with it in the same frame; the pressed one still glides open.
 * - **The shut rows' pictures load as the section nears.** To the browser a
 *   lazy picture in a shut row is never near the screen.
 * - **The open row's picture grows into its page** as its button is pressed
 *   (lib/solution-opening.ts).
 */
/** Opens a row, the browser shutting the open one, saying which way it lies. */
function openRow(list: HTMLElement, row: HTMLDetailsElement) {
  const all = [...list.querySelectorAll("details")];
  const from = all.findIndex((other) => other.open);
  list.dataset.from = all.indexOf(row) > from ? "below" : "above";
  row.open = true;
}

export function HardwareRows({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { t } = usePage();
  const router = useRouter();
  const [turns, setTurns] = useState(false);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const stopped = useRef(false);

  useEffect(() => {
    const list = root.current!;

    const near = new IntersectionObserver(
      (entries) => {
        if (!latestEntry(entries)?.isIntersecting) return;
        near.disconnect();
        for (const picture of list.querySelectorAll("img")) picture.loading = "eager";
      },
      { rootMargin: NEAR_MARGIN },
    );
    near.observe(list);
    const seen = new IntersectionObserver(
      (entries) => setInView(latestEntry(entries)?.isIntersecting ?? false),
      { threshold: IN_VIEW },
    );
    seen.observe(list);

    // Gated here, not only in CSS: _reset.scss ends every animation at once,
    // which would open row after row as fast as frames come.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setTurns(!still.matches && !stopped.current);
    sync();
    still.addEventListener("change", sync);

    // Each turn of the line, the next row.
    const onTurn = (event: AnimationEvent) => {
      if (!event.pseudoElement) return;
      const all = [...list.querySelectorAll("details")];
      openRow(list, all[(all.findIndex((row) => row.open) + 1) % all.length]!);
    };
    list.addEventListener("animationiteration", onTurn);

    // Nor a turn under a press: the row shut from under the finger before the
    // release, and its button opened nothing. Pointer events, not :active, which
    // a touch sets late or not at all; a finger that scrolls away cancels.
    const onPress = (event: PointerEvent) => setPressed(event.button === 0);
    const onRelease = () => setPressed(false);
    list.addEventListener("pointerdown", onPress);
    for (const release of RELEASES) window.addEventListener(release, onRelease);

    return () => {
      list.removeEventListener("pointerdown", onPress);
      for (const release of RELEASES) window.removeEventListener(release, onRelease);
      list.removeEventListener("animationiteration", onTurn);
      near.disconnect();
      seen.disconnect();
      still.removeEventListener("change", sync);
    };
  }, []);

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const name = (event.target as Element).closest("summary");
    const row = name?.closest("details");
    if (!name || !row) return;
    event.preventDefault();
    stopped.current = true;
    setTurns(false);
    if (row.open) return;
    const list = root.current!;
    const shut = list.querySelector<HTMLDetailsElement>("details[open]");
    list.querySelector("[data-snap]")?.removeAttribute("data-snap");
    const above = shut && shut.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING;
    if (above && !window.matchMedia(BESIDE).matches) shut.dataset.snap = "";
    const top = name.getBoundingClientRect().top;
    openRow(list, row);
    window.scrollBy({ top: name.getBoundingClientRect().top - top, behavior: "instant" });
  }

  const timer = !turns ? undefined : inView && !paused && !pressed ? "running" : "held";
  return (
    // Delegated, not a control: the controls are the native <summary> rows
    // inside, whose click is also the keyboard's Enter and Space.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- delegation to native <summary>; see above
    <div
      ref={root}
      className={styles.rows}
      data-timer={timer}
      onClick={onClick}
      onClickCapture={(event) => openPressed(event.nativeEvent, router.push)}
      onPointerOver={(event) => warmPressed(event.nativeEvent)}
      onFocus={(event) => warmPressed(event.nativeEvent)}
    >
      {turns && (
        <button
          type="button"
          className={styles.pause}
          aria-label={t.hardware.pause}
          aria-pressed={paused}
          onClick={() => setPaused((p) => !p)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor">
            <path d={paused ? "M8 5v14l11-7z" : "M6 5h4v14H6zm8 0h4v14h-4z"} />
          </svg>
        </button>
      )}
      {children}
    </div>
  );
}
