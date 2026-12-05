import styles from "./RollingText.module.scss";

/** Scripts whose letters join, which a span per letter would break apart. */
const JOINED = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

type RollingTextProps = {
  children: string;
  /** Seconds between each character starting its roll. */
  stagger?: number;
  /**
   * `letter` rolls each character in turn; `word` rolls the whole word as one
   * piece, in three elements instead of one per character. The footer used
   * `word` for a morning on 2026-09-28 to cut ~375 elements off the homepage;
   * Shivanshu asked for the per-letter roll back the same day, so nothing
   * uses `word` now and e2e/dom-budget.spec.ts carries the cost. The option
   * stays for the day the budget matters more than the roll.
   */
  by?: "letter" | "word";
  className?: string;
};

/**
 * Character-roll hover effect: each letter slides up and out while a copy
 * rolls in from below, staggered left to right.
 *
 * Server Component, no JavaScript. One span per character, and nothing else
 * per character: the incoming copy is the character's own `text-shadow`,
 * drawn one line below it, and the stagger comes from :nth-child rules in the
 * stylesheet. It was four spans and an inline style per character, which in
 * the nav and footer came to about 1,500 elements on every page, repeated in
 * the page's embedded React data (measured 2026-09-28: the footer was 1,284 of
 * the homepage's 1,870 elements). Every one was parsed, styled, laid out and
 * hydrated on load, on a phone.
 *
 * The animated copy is aria-hidden and the real text sits beside it, so
 * screen readers announce the word once, not letter by letter.
 */
export function RollingText({
  children,
  stagger = 0.02,
  by = "letter",
  className,
}: RollingTextProps) {
  // Arabic is joined writing: a letter in a span of its own takes its
  // isolated form, so the word would roll in as separate letters. Arabic
  // rolls as one piece, shaped as it is written (2.1.0).
  const whole = by === "word" || JOINED.test(children);
  return (
    <span
      className={[styles.roll, className].filter(Boolean).join(" ")}
      // One custom property per word, not one per character.
      style={
        stagger === 0.02 ? undefined : ({ "--roll-stagger": `${stagger}s` } as React.CSSProperties)
      }
    >
      {/* The accessible name. Splitting text into per-character spans makes
          some screen readers spell the word out, so the real text is here and
          the animated copy is hidden from the a11y tree. */}
      <span className={styles.label}>{children}</span>

      <span className={styles.animation} aria-hidden="true">
        {whole ? (
          <span className={styles.char}>{children}</span>
        ) : (
          [...children].map((char, i) => (
            // Characters have no stable identity; index is the correct key.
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
