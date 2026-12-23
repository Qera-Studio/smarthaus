"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { latestEntry } from "../../lib/observer";
import { usePage } from "../../lib/use-page";
import styles from "./Solution.module.scss";

/** How long each picture is the one on top, its slide included. */
export const TURN_MS = 5000;

/** The slide: 80% of the way at 0.4s, the rest over 1.1s (Shivanshu, 2026-12-21). */
export const SLIDE = { duration: 1500, easing: "cubic-bezier(0.34, 1, 0.15, 0.98)" };

/**
 * The features grid's two pictures, taking turns, the new one always sliding
 * in from the right, Arabic too (Shivanshu, 2026-12-21: no visible controls).
 *
 * It moves past five seconds, so a button over the pictures, drawing only its
 * focus ring, stops it (WCAG 2.2.2); over them, so each keeps its alt text.
 * Without JavaScript or with reduced motion only the first picture renders.
 * The turns wait off screen, in a hidden tab, and for the next to decode.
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
          // fill: without it WebKit sometimes shows the start frame once more at the end.
          next.animate({ translate: ["100% 0", "0 0"] }, { ...SLIDE, fill: "both" });
        },
        // A failed decode waits for the next turn.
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
