import { Fragment } from "react";

import type { Locale } from "../../lib/locale";
import { requestLocale } from "../../lib/request-locale";
import { getHomePage } from "../../sanity/content";
import { RollingFigures } from "./RollingFigures";
import styles from "./Stats.module.scss";

/**
 * Four figures above the hardware: the evidence James & Emma look for
 * before trusting a young brand. One large line across the column, which fills
 * in as it scrolls up the screen, and under it the four figures, spread from
 * edge to edge. The title is read, not shown (Shivanshu, 2026-12-21).
 *
 * A list, not a table or a <dl>: each item reads as one sentence ("150+
 * Households we've worked for"), number first, as it is drawn. The figures roll
 * up as they come on screen (RollingFigures), over the real text.
 */
export async function Stats() {
  const [{ stats }, locale] = await Promise.all([getHomePage(), requestLocale()]);
  return (
    <section className={styles.stats} aria-labelledby="stats" data-stats="">
      <h2 className="visually-hidden" id="stats">
        {stats.heading}
      </h2>
      <Statement text={stats.statement} locale={locale} />
      <RollingFigures className={styles.grid}>
        {stats.items.map((stat) => (
          <li key={stat.label} className={styles.card} data-reveal="">
            <span className={styles.value} data-stat-value="">
              {stat.value}
            </span>{" "}
            <span className={styles.label}>{stat.label}</span>
          </li>
        ))}
      </RollingFigures>
    </section>
  );
}

/** Tied together at the line's end: as many as a 320px phone has room for. */
const LAST_WORDS: Record<Locale, number> = { en: 4, ar: 2 };

/**
 * The line above the figures, one span to a character: the stylesheet fills
 * them in order as the line scrolls up the screen, counting them itself
 * (sibling-index), since a style attribute here would trip the strict CSP. The
 * spaces stay plain text and the spans inline, so it wraps as one paragraph
 * and a screen reader reads one sentence. Arabic goes a word at a time, since
 * a span between two letters can break their join. Its last words are tied
 * (LAST_WORDS), so they never drop to a row of one or two.
 *
 * Nothing at all where the dataset has no line yet, as a missing field is
 * empty anywhere else: production gets it only at the merge, and 2.1.0's
 * preview builds read it (a crash here failed the f2b257e preview).
 */
function Statement({ text, locale }: { text: string; locale: Locale }) {
  if (!text) return null;
  const words = text.split(" ");
  return (
    <p className={styles.statement} data-stats-statement="">
      {words.map((word, index) => (
        <Fragment key={index}>
          {index > 0 && (index > words.length - LAST_WORDS[locale] ? "\u00a0" : " ")}
          {(locale === "ar" ? [word] : Array.from(word)).map((part, at) => (
            <span key={at} className={styles.char}>
              {part}
            </span>
          ))}
        </Fragment>
      ))}
    </p>
  );
}
