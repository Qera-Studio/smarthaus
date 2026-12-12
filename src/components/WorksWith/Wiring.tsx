"use client";

import { ArrowRight } from "lucide-react";
import { isRtl } from "../../lib/locale";
import { usePage } from "../../lib/use-page";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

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
  /**
   * This page's solution: its one-line description, and a sentence naming
   * what it pairs with, for the card when the middle is picked.
   */
  centre: { id: string; name: string; line: string; body: string };
  /** The solutions it pairs with, top to bottom: the order the arrows walk them. */
  nodes: WiringNode[];
};

/**
 * Where each tab sits in the column, by how many there are: the middle row,
 * the outer two, or all three, so the drawing is always symmetrical about
 * the middle (Shivanshu, 2026-11-16). The schema allows one to three pairs.
 */
const SLOTS = [["middle"], ["top", "bottom"], ["top", "middle", "bottom"]] as const;

/**
 * The diagram and the panel (WorksWith.tsx has the rest).
 *
 * The middle sits at the diagram's left, the solutions it pairs with as tabs
 * in a column to its right, each joined to it by a wire with one turn at
 * most: the middle tab's straight across, the outer two up or down out of
 * the middle and then across. The geometry is all CSS, from the sizes of the
 * middle, the tabs and the gap between them, so nothing is measured and the
 * server's HTML is already in place. No inline styles: the strict CSP twin
 * would report them.
 *
 * ## Nothing moves by itself
 *
 * It rests on the middle's own card, and changes only when the visitor picks:
 * the picked tab's wire is then lit end to end, and stays so. The cycle down
 * the column, the glowing bar that timed it, the draw-in and the pause button
 * they needed are gone (Shivanshu, 2026-12-12), so there is no timer, no
 * observer and nothing for reduced motion to leave out.
 *
 * ## What a screen reader hears
 *
 * Every panel is in the HTML, stacked in one place, so the panel is as tall
 * as its longest and never jumps; the hidden ones are hidden from everyone.
 * A pick is announced in a polite live region of its own.
 */
export function Wiring({ centre, nodes }: Props) {
  const [selected, setSelected] = useState(centre.id);
  const [said, setSaid] = useState("");
  const { t } = usePage();
  const { when: WHEN, then: THEN } = t.worksWith;
  const root = useRef<HTMLDivElement>(null);

  const slots = SLOTS[nodes.length - 1] ?? [];

  const pick = (id: string) => {
    setSelected(id);
    setSaid(announce(id));
  };

  const announce = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return `${centre.name}: ${centre.line}`;
    return `${node.name}: ${node.pair.title}. ${WHEN} ${node.pair.trigger}. ${THEN} ${node.pair.action}.`;
  };

  // The arrows walk the middle and the tabs, in order; Enter and Space are
  // the buttons' own. Left and right swap in Arabic, where the diagram is
  // mirrored and the tabs lie to the middle's left.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const across = isRtl(root.current) ? -1 : 1;
    const step = { ArrowRight: across, ArrowDown: 1, ArrowLeft: -across, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = Array.from(root.current!.querySelectorAll<HTMLButtonElement>("[data-node]"));
    const at = all.indexOf(event.currentTarget);
    all[(at + step + all.length) % all.length]!.focus();
  };

  return (
    <div ref={root} className={styles.stage}>
      <div className={styles.diagram}>
        {/* Drawn first; each wire ends at an edge, so nothing paints over another. */}
        <div className={styles.wires} aria-hidden="true">
          {nodes.map((node, i) => (
            <span
              key={node.id}
              className={styles.wire}
              data-slot={slots[i]}
              data-lit={node.id === selected ? "" : undefined}
            />
          ))}
        </div>

        <button
          type="button"
          className={styles.centre}
          data-node=""
          aria-pressed={selected === centre.id}
          onClick={() => pick(centre.id)}
          onKeyDown={onKeyDown}
        >
          <span className={styles.icon} data-icon={centre.id} aria-hidden="true" />
          <span className={styles.centreName}>{centre.name}</span>
        </button>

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
                onKeyDown={onKeyDown}
              >
                <span className={styles.icon} data-icon={node.id} aria-hidden="true" />
                <span className={styles.label}>{node.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.panel}>
        <Variant id={centre.id} selected={selected} label={centre.name} title={centre.line}>
          <p className={styles.body}>{centre.body}</p>
        </Variant>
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
                Explore {node.name}
              </Button>
            </div>
          </Variant>
        ))}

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
