import { MARK_PATHS, MARK_TRANSFORM, WORDMARK_PATHS, WORDMARK_TRANSFORM } from "./brand-art";

/**
 * The footer's mark or wordmark, decorative. Duplicates Logo's `variant`
 * (brand-art.ts copies its paths); replace with <Logo variant="mark" /> and
 * "wordmark".
 */

const VIEW_BOX = {
  mark: "0 -3 149.5 155",
  wordmark: "211 -3 865.5 155",
} as const;

export function BrandArt({ part, className }: { part: keyof typeof VIEW_BOX; className?: string }) {
  const [transform, paths] =
    part === "mark"
      ? ([MARK_TRANSFORM, MARK_PATHS] as const)
      : ([WORDMARK_TRANSFORM, WORDMARK_PATHS] as const);

  return (
    <svg
      viewBox={VIEW_BOX[part]}
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...(className ? { className } : {})}
    >
      <g transform={transform}>
        {paths.map((d) => (
          // An attribute, so the footer wordmark's CSS gradient fill overrides it.
          <path key={d} fill="currentColor" d={d} />
        ))}
      </g>
    </svg>
  );
}
