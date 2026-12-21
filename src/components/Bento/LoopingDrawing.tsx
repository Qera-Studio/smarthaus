"use client";

import { useEffect, useState } from "react";

import styles from "./LoopingDrawing.module.scss";

/**
 * A drawing that loops, and the way to stop it. The drawing is a file that
 * animates itself, shown by an <img>, so none of its hundreds of lines are in
 * the page; what an <img> shows cannot be paused, so stopping it is showing
 * the still copy beside it (`privacy.svg`, `privacy-still.svg`). Two files, not
 * one with a #still in it: WebKit does not read a new fragment on a file it
 * already has, and Chromium loses it (2026-12-21).
 *
 * The loops never end, so each needs a stop (WCAG 2.2.2): a button over the
 * drawing that draws nothing but the keyboard's focus ring, as the solution
 * pages' two pictures have (TurningPictures).
 *
 * The server's HTML holds the still, which is what a visitor without
 * JavaScript or with reduced motion has, and there is no button then.
 */
export function LoopingDrawing({
  src,
  width,
  height,
  alt,
  className,
  stop,
  start,
}: {
  /** The looping file; its still is the same name with -still. */
  src: string;
  width: number;
  height: number;
  alt: string;
  className?: string;
  /** What the button says a press does, in the page's language. */
  stop: string;
  start: string;
}) {
  const [moves, setMoves] = useState(false);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMoves(!still.matches);
    sync();
    still.addEventListener("change", sync);
    return () => still.removeEventListener("change", sync);
  }, []);

  return (
    <div className={className ? `${styles.box} ${className}` : styles.box}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG that animates itself, which next/image would only wrap */}
      <img
        className={styles.drawing}
        src={moves && !stopped ? src : src.replace(".svg", "-still.svg")}
        width={width}
        height={height}
        alt={alt}
        loading="lazy"
      />
      {moves && (
        <button
          type="button"
          className={styles.stop}
          aria-label={stopped ? start : stop}
          onClick={() => setStopped((was) => !was)}
        />
      )}
    </div>
  );
}
