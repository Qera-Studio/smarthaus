"use client";

import { useEffect, useRef, useState } from "react";
import { usePage } from "@/lib/use-page";
import type { LegalSection } from "./sections";
import styles from "./LegalPage.module.scss";

type LegalTocProps = {
  sections: readonly LegalSection[];
  /** Accessible name for the <nav>, e.g. "Privacy Policy sections". */
  label: string;
};

/**
 * The table of contents, marking the section being read: the last heading above
 * a reading line. Observers and `scrollend` trigger it, never a scroll listener
 * (docs/project-guide.md).
 */
export function LegalToc({ sections, label }: LegalTocProps) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? "");
  const { t } = usePage();
  // Bumped on resize to rebuild the observers, whose rootMargin depends on it.
  const [viewportEpoch, setViewportEpoch] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const headings = sections
      .map(({ id }) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return;

    // The reading line hangs from --legal-anchor-offset, the token that keeps an
    // anchored heading clear of the nav, so the two cannot drift apart. Read
    // from a heading: it is declared on .page and does not reach <html>.
    const styleLine = Number.parseFloat(
      getComputedStyle(headings[0]!).getPropertyValue("--legal-anchor-offset"),
    );
    // 160px below it, so a section is current while its heading is still in view.
    const LINE = (Number.isFinite(styleLine) ? styleLine : 96) + 160;

    // Reads positions rather than keeping observer state: headings far above
    // the viewport stop reporting, which left the rail stuck on section 1.
    const sync = () => {
      // At the page's foot the last short sections never reach the line, so the
      // last heading is the one being read.
      const scrollBottom = window.scrollY + window.innerHeight;
      // Tolerance: the scroll maximum is fractional at non-integer zoom.
      if (scrollBottom >= document.documentElement.scrollHeight - 2) {
        setActiveId(headings[headings.length - 1]!.id);
        return;
      }

      let current = sections[0]?.id ?? "";
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= LINE) {
          current = heading.id;
        } else {
          break;
        }
      }
      setActiveId(current);
    };

    // The observers only trigger `sync`, which re-reads every position.
    const io = new IntersectionObserver(sync, {
      rootMargin: "100% 0px 100% 0px",
      threshold: [0, 0.5, 1],
    });
    for (const heading of headings) io.observe(heading);

    // A second root, a ~2px band at the line itself, so each heading reports
    // as it crosses: Safari has no `scrollend`, so observers are all it has.
    const lineIo = new IntersectionObserver(sync, {
      rootMargin: `-${LINE}px 0px -${Math.max(0, window.innerHeight - LINE - 2)}px 0px`,
      threshold: [0, 1],
    });
    for (const heading of headings) lineIo.observe(heading);

    // A resize rebuilds the observers: lineIo's band is computed from innerHeight.
    const onResize = () => {
      sync();
      setViewportEpoch((n) => n + 1);
    };
    window.addEventListener("resize", onResize, { passive: true });
    // Hash navigation and back/forward do not always produce a crossing.
    window.addEventListener("hashchange", sync);

    // A scroll that stops without crossing a heading left the rail stale.
    // `scrollend` fires once per scroll, not per frame, so the rule against
    // scroll listeners does not cover it. Not in Safari: the observers stay.
    window.addEventListener("scrollend", sync, { passive: true });

    sync();

    return () => {
      io.disconnect();
      lineIo.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("scrollend", sync);
    };
  }, [sections, viewportEpoch]);

  // Keeps the active entry in an overflowing rail's view, only as far as needed.
  // The list is scrolled, never the entry into view, which scrolls the page too.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !active) return;
    const rail = list.getBoundingClientRect();
    const entry = active.getBoundingClientRect();
    const top = Math.min(0, entry.top - rail.top) || Math.max(0, entry.bottom - rail.bottom);
    if (!top) return;
    // An explicit "smooth" beats the reduced-motion reset in _reset.scss.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ top, behavior: still ? "auto" : "smooth" });
  }, [activeId]);

  return (
    <nav className={styles.toc} aria-label={label}>
      <p className={styles.tocHeading}>{t.onThisPage}</p>
      <ol className={styles.tocList} ref={listRef}>
        {sections.map(({ id, title, short }) => {
          const isActive = id === activeId;
          return (
            <li key={id} className={styles.tocItem}>
              <a
                href={`#${id}`}
                className={styles.tocLink}
                data-active={isActive ? "true" : undefined}
                // Only the active entry is announced as current.
                aria-current={isActive ? "true" : undefined}
              >
                {short ?? title}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
