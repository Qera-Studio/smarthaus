"use client";

import { ArrowRight } from "lucide-react";
import { isRtl } from "../../lib/locale";
import { usePage } from "../../lib/use-page";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import type { WorksWithPair } from "../../sanity/types";
import { Button } from "../Button";
import styles from "./WorksWith.module.scss";

export type WiringNode = {
  id: string;
  name: string;
  href: string;
  /** What this page's solution and this one do together. */
  pair: WorksWithPair;
};

type Props = {
  /** This page's solution, the square the wires leave from. */
  centre: { id: string; name: string };
  /** The solutions it pairs with, top to bottom: the order the panel cycles in. */
  nodes: WiringNode[];
};

/** Each tab's row, by how many there are, so the drawing is symmetrical (Shivanshu, 2026-11-16). */
const SLOTS = [["middle"], ["top", "bottom"], ["top", "middle", "bottom"]] as const;

/**
 * The diagram and the panel (WorksWith.tsx has the rest). The geometry is all
 * CSS, so nothing is measured; no inline styles, which the strict CSP twin
 * would report.
 *
 * Once on screen the panel steps through the pairs, a CSS animation's end as
 * the timer, drawn as a bar along the picked wire. It loops past five seconds,
 * so it has a pause button (WCAG 2.2.2); it stops for good once a tab is
 * pointed at, focused or picked, holds off screen, and never starts under
 * reduced motion.
 *
 * Every panel is in the HTML, stacked, so the box never jumps. A pick is
 * announced in a live region; the cycle is not.
 */
export function Wiring({ centre, nodes }: Props) {
  const [selected, setSelected] = useState(nodes[0]!.id);
  const [motion, setMotion] = useState(false);
  const [took, setTook] = useState(false);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [said, setSaid] = useState("");
  const { t } = usePage();
  const { when: WHEN, then: THEN } = t.worksWith;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setMotion(true);
    const io = new IntersectionObserver((entries) => {
      setInView(entries[entries.length - 1]!.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const slots = SLOTS[nodes.length - 1] ?? [];
  const cycle = nodes.map((node) => node.id);
  const cycling = motion && !took && cycle.length > 1;
  const stop = () => setTook(true);

  const pick = (id: string) => {
    setTook(true);
    setSelected(id);
    setSaid(announce(id));
  };

  const announce = (id: string) => {
    const node = nodes.find((n) => n.id === id)!;
    return `${node.name}: ${node.pair.title}. ${WHEN} ${node.pair.trigger}. ${THEN} ${node.pair.action}.`;
  };

  // The arrows walk the tabs in order; left and right swap in the mirrored Arabic diagram.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const across = isRtl(root.current) ? -1 : 1;
    const step = { ArrowRight: across, ArrowDown: 1, ArrowLeft: -across, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = Array.from(root.current!.querySelectorAll<HTMLButtonElement>("[data-node]"));
    const at = all.indexOf(event.currentTarget);
    all[(at + step + all.length) % all.length]!.focus();
  };

  const nodeEvents = {
    onKeyDown,
    onFocus: stop,
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === "mouse") stop();
    },
  };

  return (
    <div ref={root} className={styles.stage} data-paused={paused || !inView ? "" : undefined}>
      <div className={styles.diagram}>
        {/* Drawn first; each wire ends at an edge, so nothing paints over another. */}
        <div className={styles.wires} aria-hidden="true">
          {nodes.map((node, i) => {
            const picked = node.id === selected;
            return (
              <span
                key={node.id}
                className={styles.wire}
                data-slot={slots[i]}
                data-lit={picked && !cycling ? "" : undefined}
              >
                {picked && cycling ? (
                  <>
                    {slots[i] === "middle" ? null : <span className={styles.rise} />}
                    <span className={styles.run} />
                  </>
                ) : null}
              </span>
            );
          })}
        </div>

        {/* A label, not a button: it has no card of its own (Shivanshu, 2026-12-19). */}
        <div className={styles.centre}>
          <span className={styles.icon} data-icon={centre.id} aria-hidden="true" />
          <span className={styles.centreName}>{centre.name}</span>
        </div>

        <ul className={styles.tabs}>
          {nodes.map((node, i) => (
            <li key={node.id} className={styles.place} data-slot={slots[i]}>
              <button
                type="button"
                className={styles.tab}
                data-node=""
                aria-pressed={selected === node.id}
                aria-label={t.worksWith.tab(node.name, centre.name)}
                onClick={() => pick(node.id)}
                {...nodeEvents}
              >
                <span className={styles.icon} data-icon={node.id} aria-hidden="true" />
                <span className={styles.label}>{node.name}</span>
              </button>
            </li>
          ))}
        </ul>

        {cycling ? (
          // Keyed on the pick, so each pair gets a fresh run.
          <span
            key={selected}
            className={styles.timer}
            data-running={inView && !paused ? "" : undefined}
            aria-hidden="true"
            onAnimationEnd={() =>
              setSelected((now) => cycle[(cycle.indexOf(now) + 1) % cycle.length]!)
            }
          />
        ) : null}
      </div>

      <div className={styles.panel}>
        {nodes.map((node) => (
          <Variant
            key={node.id}
            id={node.id}
            selected={selected}
            label={node.name}
            title={node.pair.title}
          >
            <p className={styles.chips}>
              <span className={styles.chip}>
                <strong>{WHEN}</strong> {node.pair.trigger}
              </span>
              <ArrowRight className={styles.arrow} size={16} aria-hidden="true" />
              <span className={styles.chip}>
                <strong>{THEN}</strong> {node.pair.action}
              </span>
            </p>
            <p className={styles.body}>{node.pair.body}</p>
            {/* Pinned to the card's foot, whatever is above it (Shivanshu, 2026-11-16). */}
            <div className={styles.cta}>
              <Button href={node.href} variant="inverse" size="sm">
                {t.worksWith.explore(node.name)}
              </Button>
            </div>
          </Variant>
        ))}

        {motion ? (
          <button
            type="button"
            className={styles.pause}
            aria-label={t.worksWith.pause}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            <svg
              className={styles.glyphPause}
              viewBox="0 0 24 24"
              width="18"
              height="18"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            </svg>
            <svg
              className={styles.glyphPlay}
              viewBox="0 0 24 24"
              width="18"
              height="18"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>
        ) : null}

        <p className="visually-hidden" aria-live="polite">
          {said}
        </p>
      </div>
    </div>
  );
}

function Variant({
  id,
  selected,
  label,
  title,
  children,
}: {
  id: string;
  selected: string;
  label: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.variant} data-panel={id} data-shown={id === selected ? "" : undefined}>
      <p className={styles.panelLabel}>{label}</p>
      <h3 className={styles.panelTitle}>{title}</h3>
      {children}
    </div>
  );
}
