import { Fragment } from "react";

import type { Locale } from "../../lib/locale";
import { requestLocale } from "../../lib/request-locale";
import { getHomePage } from "../../sanity/content";
import { RollingFigures } from "./RollingFigures";
import styles from "./Stats.module.scss";

/**
 * One large line that fills in on scroll, then the four figures. The title is
 * read, not shown (Shivanshu, 2026-12-21). A list, not a <dl>: each item reads
 * as one sentence, number first.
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
 * One span per character, filled in order by the stylesheet (sibling-index,
 * no style attribute); spaces stay text so it reads as one sentence. Arabic
 * goes by word, since a span inside a word breaks the letters' join. Renders
 * nothing when the dataset has no line yet.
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
