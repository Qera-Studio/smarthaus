"use client";

import { useEffect } from "react";

/** How far above the screen's foot something has to come before it reveals. */
export const REVEAL_MARGIN = "0px 0px -10% 0px";

/**
 * The homepage's scroll reveal: moves data-reveal, and globals.scss animates
 * it. Only what is still below the screen when this runs is hidden, so nothing
 * on screen waits for JavaScript, LCP included.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const below = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (el) => el.getBoundingClientRect().top >= window.innerHeight,
    );
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-reveal", "in");
          seen.unobserve(entry.target);
        }
      },
      { rootMargin: REVEAL_MARGIN },
    );
    for (const el of below) {
      el.setAttribute("data-reveal", "waiting");
      seen.observe(el);
    }

    // A heading ends with its last word, whichever that is.
    const letGo = ({ target }: AnimationEvent) => {
      const el = (target as Element).closest('[data-reveal="in"]');
      const playing = (animation: Animation) =>
        (animation as CSSAnimation).animationName?.startsWith("reveal-") &&
        animation.playState !== "finished";
      if (el && !el.getAnimations({ subtree: true }).some(playing)) {
        el.setAttribute("data-reveal", "");
      }
    };
    document.addEventListener("animationend", letGo);

    return () => {
      document.removeEventListener("animationend", letGo);
      seen.disconnect();
      for (const el of below) el.setAttribute("data-reveal", "");
    };
  }, []);

  return null;
}
