import Image from "next/image";
import type { ReactNode } from "react";

import type { ProcessLayout, ProcessPage as ProcessPageData } from "../../sanity/types";
import styles from "./Process.module.scss";

/** Slot widths, named so the same string cannot drift between two layouts. */
const HALF = "(min-width: 1440px) 720px, 50vw";
const THREE_QUARTERS = "(min-width: 1440px) 1080px, 75vw";
const FULL = "(min-width: 1440px) 1440px, 100vw";

/** Each layout's slot `sizes`: the grid, not the picture, decides the drawn width. */
export const SLOT_SIZES: Readonly<Record<ProcessLayout, readonly string[]>> = {
  intro: [],
  portraitLead: [HALF, HALF],
  wideRight: [THREE_QUARTERS],
  bannerSplit: [FULL, THREE_QUARTERS],
  stacked: [FULL],
  offsetPair: [THREE_QUARTERS, THREE_QUARTERS],
};

/**
 * One sheet of the process stack. The layouts differ only in their grid, so
 * `page.layout` picks the class; images fill the slots in order. The title is
 * an h3 under the section's h2. `label` replaces the "Step 01" line.
 */
export function ProcessPage({
  page,
  label,
  stepLabel,
  steps,
}: {
  page: ProcessPageData;
  label?: ReactNode;
  /** The word before the step number: "Step". */
  stepLabel: string;
  /** On the intro: the steps that follow, listed by number, name and time. */
  steps?: readonly ProcessPageData[];
}) {
  return (
    <li
      className={`${styles.sheet} ${styles[page.layout]}`}
      // Every sheet is dark: the light cursor dot applies.
      data-ground="dark"
    >
      <div className={styles.content}>
        {/* "Step 01", not a bare number, which is ambiguous to everyone. */}
        {label ??
          (page.step && (
            <p className={styles.step}>
              {stepLabel} {page.step}
            </p>
          ))}
        <h3 className={styles.title}>{page.title}</h3>
        {page.body.map((paragraph) => (
          <p key={paragraph} className={styles.body}>
            {paragraph}
          </p>
        ))}
        <p className={styles.duration}>{page.duration}</p>
      </div>

      {steps && (
        <ol className={styles.index}>
          {steps.map((step) => (
            <li key={step.id} className={styles.indexStep}>
              <span className={styles.indexNumber}>{step.step}</span>
              <span className={styles.indexTitle}>{step.title}</span>
              <span className={styles.indexDuration}>{step.duration}</span>
            </li>
          ))}
        </ol>
      )}

      {page.images?.map((image, index) => (
        <div
          key={image.src}
          // `.slot1`, `.slot2`: the stylesheet places each slot per layout.
          className={`${styles.frame} ${styles[`slot${index + 1}`]}`}
        >
          <Image
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes={SLOT_SIZES[page.layout][index]}
            className={styles.image}
            // Low on the page: none of these may become the LCP element.
            loading="lazy"
          />
        </div>
      ))}
    </li>
  );
}
