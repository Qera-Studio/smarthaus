import { useState } from "react";

import { usePage } from "../../../lib/use-page";
import { longDate, visitMonths } from "../../../lib/visit-dates";
import field from "../contact/page.module.scss";
import styles from "./page.module.scss";

/** A Monday, to head the columns from: the week starts there. */
const MONDAY = Date.UTC(2026, 11, 21);
const DAY_MS = 86_400_000;

/**
 * The day, as a month at a time of native radios: one group across the three
 * months, so picking a day in one lets go of a day in another. Arrow keys move
 * through the days that can be picked, as in any group of radios.
 */
export function Calendar({
  label,
  start,
  error,
}: {
  label: string;
  /** The day picked already, when a send that failed came back with one. */
  start: string;
  error: string | undefined;
}) {
  const { t } = usePage();
  const v = t.visit;
  // Worked out as the step opens: the server checks the day again on sending.
  const [months] = useState(() => visitMonths(new Date()));
  const [shown, setShown] = useState(() =>
    Math.max(
      0,
      months.findIndex(({ first }) => first.slice(0, 7) === start.slice(0, 7)),
    ),
  );
  const say = (options: Intl.DateTimeFormatOptions, date: number | string) =>
    new Intl.DateTimeFormat(t.intl, { ...options, timeZone: "UTC" }).format(new Date(date));

  /** An arrow stays in place at either end, so the one pressed keeps focus. */
  const arrow = (by: 1 | -1, name: string) => {
    const spent = !months[shown + by];
    return (
      <button
        type="button"
        className={styles.arrow}
        aria-label={name}
        aria-disabled={spent || undefined}
        data-by={by}
        onClick={() => {
          if (!spent) setShown(shown + by);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
    );
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby="visit-date"
      aria-describedby={error ? "date-error" : undefined}
      className={styles.calendar}
      data-js=""
    >
      <div className={styles.groupHead}>
        <span id="visit-date" className={field.label}>
          {label}
        </span>
      </div>
      <div className={styles.monthHead}>
        <span className={styles.month} aria-live="polite">
          {say({ month: "long", year: "numeric" }, months[shown]!.first)}
        </span>
        {arrow(-1, v.previousMonth)}
        {arrow(1, v.nextMonth)}
      </div>
      <div className={styles.week} aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i}>{say({ weekday: v.weekday }, MONDAY + i * DAY_MS)}</span>
        ))}
      </div>
      {months.map(({ first, blanks, days }, i) => (
        <div key={first} className={styles.week} hidden={i !== shown}>
          {/* The first of the month, under its own day of the week. */}
          {Array.from({ length: blanks }, (_, n) => (
            <span key={n} />
          ))}
          {days.map(({ iso, day, today, open }) => (
            <label key={iso} className={styles.day} data-today={today || undefined}>
              <input
                type="radio"
                name="date"
                value={iso}
                defaultChecked={iso === start}
                disabled={!open}
                className="visually-hidden"
                aria-label={longDate(iso, t.intl) + (today ? v.todayMark : "")}
              />
              <span aria-hidden="true">{day}</span>
            </label>
          ))}
        </div>
      ))}
      {error && (
        <p id="date-error" className={field.fieldError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
