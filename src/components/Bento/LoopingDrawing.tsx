"use client";

import { useEffect, useState } from "react";

import styles from "./LoopingDrawing.module.scss";

/**
 * A self-animating SVG in an <img>, stopped (WCAG 2.2.2) by swapping in its
 * still twin (`x-still.svg`): a #still fragment fails in WebKit and Chromium.
 * The button over it draws only a focus ring. The server renders the still,
 * so no JavaScript or reduced motion means no loop and no button.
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
