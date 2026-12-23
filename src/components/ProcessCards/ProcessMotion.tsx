"use client";

import { useEffect } from "react";

/** How much of a card has to be on screen before its drawing moves. */
export const MOTION_THRESHOLD = 0.5;

/**
 * Sets data-motion on a card once it is half on screen, which plays its
 * drawing's CSS run (under five seconds, WCAG 2.2.2). Never under reduced
 * motion.
 */
export function ProcessMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-motion]"));
    const seen = new IntersectionObserver(
      (entries) => {
        // Reset only once wholly off, so a card at the edge never restarts.
        for (const entry of entries) {
          if (!entry.isIntersecting) entry.target.setAttribute("data-motion", "");
          else if (entry.intersectionRatio >= MOTION_THRESHOLD) {
            entry.target.setAttribute("data-motion", "in");
          }
        }
      },
      // Zero too, or a card under half on screen never reports leaving.
      { threshold: [0, MOTION_THRESHOLD] },
    );
    for (const card of cards) seen.observe(card);

    return () => {
      seen.disconnect();
      for (const card of cards) card.setAttribute("data-motion", "");
    };
  }, []);

  return null;
}
