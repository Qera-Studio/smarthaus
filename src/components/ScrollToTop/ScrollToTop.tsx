"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ScrollToTop.module.scss";
import { latestEntry } from "@/lib/observer";
import { usePage } from "@/lib/use-page";

/**
 * A back-to-top button, shown once a sentinel at the page top scrolls out
 * (IntersectionObserver, not a scroll listener). brown-600 holds 3:1 on both
 * the light canvas and the dark footer.
 */
export function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const { t } = usePage();
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      setVisible(!latestEntry(entries)?.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      {/* Marks the top of the page. Once it scrolls out, the button shows. */}
      <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />

      <button
        type="button"
        className={styles.button}
        data-visible={visible || undefined}
        // A faded-out button is still focusable, so hide it from Tab and AT.
        inert={!visible || undefined}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label={t.backToTop}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
          <path d="M11 20V7.8l-5.6 5.6L4 12l8-8 8 8-1.4 1.4L13 7.8V20z" />
        </svg>
      </button>
    </>
  );
}
