"use client";

import { useEffect } from "react";

/** How much of a card has to be on screen before its drawing moves. */
export const MOTION_THRESHOLD = 0.5;

/**
 * The process drawings' start (Shivanshu, 2026-12-19): a card marked
 * data-motion plays its drawing's run, under five seconds, each time it comes
 * on screen, and rests once it is done. The run is CSS (ProcessCards.module.scss);
 * this only moves the attribute, so without JavaScript the drawings stand
 * still. Never under reduced motion.
 */
export function ProcessMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-motion]"));
    const seen = new IntersectionObserver(
      (entries) => {
        // Started at half on screen, and ready again only once wholly off
        // it, so a card at the screen's edge never starts over and over.
        for (const entry of entries) {
          if (!entry.isIntersecting) entry.target.setAttribute("data-motion", "");
          else if (entry.intersectionRatio >= MOTION_THRESHOLD) {
            entry.target.setAttribute("data-motion", "in");
          }
        }
      },
      // Zero as well: a box counts as intersecting only from the lowest
      // threshold, so with the half alone a card under half on screen was off it.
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
