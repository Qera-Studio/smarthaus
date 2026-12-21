import { useId } from "react";
import {
  MARK_BASE,
  MARK_ORIGIN_X,
  MARK_ORIGIN_Y,
  MARK_TOP,
  MARK_TRANSFORM,
  MARK_VIEW_BOX,
  STRANDS,
} from "../Logo/strands";
import styles from "./Loader.module.scss";

/** Animation order, centre outward by the strands' tips; a step's strands move together. */
const STEPS = [["centre"], ["innerLeft", "innerRight"], ["outerLeft", "outerRight"]] as const;

const STEP_OF = new Map(STEPS.flatMap((ids, step) => ids.map((id) => [id, step] as const)));

type LoaderProps = {
  /**
   * Width of the mark in px, for /loader-preview only. Omitted, the stylesheet
   * sizes it and no style attribute reaches the HTML for the strict CSP twin.
   */
  size?: number;
  /** Seconds for one full cycle, for tuning in /loader-preview only. */
  cycleSeconds?: number;
  /** Status text, announced once when the loader appears; the mark is decorative. */
  label?: string;
};

/**
 * The dome mark assembling itself, as a loading indicator: each strand grows
 * from its base to its tip, centre outward, then is swallowed into its tip in
 * the same order, and it repeats.
 *
 * Clip rectangles, not stroke-dashoffset: each strand is a closed filled
 * outline, so dashing would trace its perimeter. Clipping the real fill keeps
 * the loader on the logo's own coordinates. Under reduced motion the finished
 * mark shows, and the live region still says "loading".
 */
export function Loader({ size, cycleSeconds, label = "Loading" }: LoaderProps) {
  // Clip ids are document-wide, so two loaders need their own.
  const clipId = useId();

  return (
    <div
      className={styles.loader}
      // Not aria-busy: the loader stands in for the content, it does not contain it.
      {...(size || cycleSeconds
        ? {
            style: {
              ...(size ? { "--loader-size": `${size}px` } : {}),
              ...(cycleSeconds ? { "--loader-cycle": `${cycleSeconds}s` } : {}),
            } as React.CSSProperties,
          }
        : {})}
    >
      <svg
        className={styles.mark}
        viewBox={MARK_VIEW_BOX}
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          {STRANDS.map((strand) => (
            <clipPath key={strand.id} id={`${clipId}-${strand.id}`}>
              {/*
                Static geometry, moved by a CSS transform: WebKit claims to
                animate a rect's y/height and does not (see .window).
              */}
              {/*
                In the paths' space, not the viewBox's: the clip resolves inside
                the group's transform, which MARK_ORIGIN_X/Y undo.
              */}
              <rect
                className={styles.window}
                x={MARK_ORIGIN_X}
                width={149.5}
                y={MARK_ORIGIN_Y + MARK_TOP}
                height={MARK_BASE - MARK_TOP}
                data-step={STEP_OF.get(strand.id) ?? 0}
              />
            </clipPath>
          ))}
        </defs>

        <g transform={MARK_TRANSFORM}>
          {STRANDS.map((strand) => (
            <path
              key={strand.id}
              d={strand.d}
              fill="currentColor"
              clipPath={`url(#${clipId}-${strand.id})`}
            />
          ))}
        </g>
      </svg>

      {/* The only thing announced: a polite live region, read once on mount. */}
      <span role="status" className="visually-hidden">
        {label}
      </span>
    </div>
  );
}
