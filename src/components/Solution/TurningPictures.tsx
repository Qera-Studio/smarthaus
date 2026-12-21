"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { latestEntry } from "../../lib/observer";
import { usePage } from "../../lib/use-page";
import styles from "./Solution.module.scss";

/** How long each picture is the one on top, its slide included. */
export const TURN_MS = 5000;

/**
 * The slide, 1.5s in all: 80% of the way at 0.4s, and the last 20% over the
 * other 1.1s (Shivanshu, 2026-12-21). The softest start that still gets there:
 * no frame covers more than 4% of the way.
 */
export const SLIDE = { duration: 1500, easing: "cubic-bezier(0.34, 1, 0.15, 0.98)" };

/**
 * The features grid's two pictures, taking turns (Shivanshu, 2026-12-21: "no
 * controls, no progress bar, nothing, just image changing, new one comes from
 * right to left, always"). The new one slides in over the last, which stays
 * put under it. From the right in Arabic too: always means always.
 *
 * It moves by itself for longer than five seconds, so it needs a way to stop
 * it (WCAG 2.2.2): a button over the pictures that draws nothing but the
 * keyboard's focus ring. Over them, not round them, so each keeps its own alt
 * text. Nothing is announced; a turn is not news.
 *
 * The server's HTML holds the first picture alone, which is what a visitor
 * without JavaScript or with reduced motion has. The second comes with the
 * button, under the first and loading lazily, and no picture slides in before
 * it is decoded. The turns wait off screen and in a hidden tab.
 */
export function TurningPictures({
  children,
  second,
}: {
  /** The first picture, marked data-top. */
  children: ReactNode;
  second: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [moves, setMoves] = useState(false);
  const [stopped, setStopped] = useState(false);
  const { t } = usePage();

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMoves(!still.matches);
    sync();
    still.addEventListener("change", sync);
    return () => still.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!moves || stopped) return;
    const cover = button.current!;

    const turn = () => {
      // The one underneath is next.
      const [next, last] = [...cover.parentElement!.querySelectorAll("img")].sort(
        (a, b) => Number(a.hasAttribute("data-top")) - Number(b.hasAttribute("data-top")),
      ) as [HTMLImageElement, HTMLImageElement];
      if (document.hidden || !next.complete) return;
      next.decode().then(
        () => {
          last.removeAttribute("data-top");
          next.setAttribute("data-top", "");
          // Held at its end: without that, WebKit puts the picture back at the
          // right edge for the last frame of about one slide in thirty.
          next.animate({ translate: ["100% 0", "0 0"] }, { ...SLIDE, fill: "both" });
        },
        // It failed, or its size changed as it was read: the next turn asks again.
        () => {},
      );
    };

    let turns: ReturnType<typeof setInterval>;
    const seen = new IntersectionObserver((entries) => {
      clearInterval(turns);
      if (latestEntry(entries)?.isIntersecting) turns = setInterval(turn, TURN_MS);
    });
    seen.observe(cover);
    return () => {
      seen.disconnect();
      clearInterval(turns);
    };
  }, [moves, stopped]);

  return (
    <>
      {children}
      {moves && (
        <>
          {second}
          <button
            ref={button}
            type="button"
            className={styles.stop}
            aria-label={stopped ? t.pictures.start : t.pictures.stop}
            onClick={() => setStopped((was) => !was)}
          />
        </>
      )}
    </>
  );
}
