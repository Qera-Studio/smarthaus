import styles from "./RollingText.module.scss";

/** Scripts whose letters join, which a span per letter would break apart. */
const JOINED = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

type RollingTextProps = {
  children: string;
  /** Seconds between each character starting its roll. */
  stagger?: number;
  /** `word` rolls the whole word as one piece, in three elements, not one per character. */
  by?: "letter" | "word";
  className?: string;
};

/**
 * Character-roll hover effect, with no JavaScript. One span per character and
 * nothing more, for the page's element count: the incoming copy is the
 * character's own `text-shadow`, the stagger :nth-child rules.
 */
export function RollingText({
  children,
  stagger = 0.02,
  by = "letter",
  className,
}: RollingTextProps) {
  // A joined letter alone in a span takes its isolated form, so Arabic rolls whole.
  const whole = by === "word" || JOINED.test(children);
  return (
    <span
      className={[styles.roll, className].filter(Boolean).join(" ")}
      // One custom property per word, not one per character.
      style={
        stagger === 0.02 ? undefined : ({ "--roll-stagger": `${stagger}s` } as React.CSSProperties)
      }
    >
      {/* The accessible name: per-character spans make some screen readers spell it out. */}
      <span className={styles.label}>{children}</span>

      <span className={styles.animation} aria-hidden="true">
        {whole ? (
          <span className={styles.char}>{children}</span>
        ) : (
          [...children].map((char, i) => (
            <span key={i} className={styles.char}>
              {/* Non-breaking space keeps the cell width for real spaces. */}
              {char === " " ? " " : char}
            </span>
          ))
        )}
      </span>
    </span>
  );
}
