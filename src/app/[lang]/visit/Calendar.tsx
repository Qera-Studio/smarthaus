import { useState } from "react";

import { usePage } from "../../../lib/use-page";
import { longDate, visitMonths } from "../../../lib/visit-dates";
import field from "../contact/page.module.scss";
import styles from "./page.module.scss";

/** A Monday, to head the columns from: the week starts there. */
const MONDAY = Date.UTC(2026, 11, 21);
const DAY_MS = 86_400_000;

/**
 * The day, as a month at a time of native radios. Only the month shown is in
 * the page: with all three in one group, a day picked in one month was where
 * Safari's Tab went, so the days of the others could not be reached from a
 * keyboard. The day itself is a hidden input, since its month may not be the
 * one shown, and the radios' own name is no field's.
 */
export function Calendar({
  label,
  date,
  error,
  onPick,
}: {
  label: string;
  /** The day picked, YYYY-MM-DD, or "" until there is one. */
  date: string;
  error: string | undefined;
  onPick: (date: string) => void;
}) {
  const { t } = usePage();
  const v = t.visit;
  // Worked out as the step opens: the server checks the day again on sending.
  const [months] = useState(() => visitMonths(new Date()));
  const [shown, setShown] = useState(() =>
    Math.max(
      0,
      months.findIndex(({ first }) => first.slice(0, 7) === date.slice(0, 7)),
    ),
  );
  const { first, blanks, days } = months[shown]!;
  const say = (options: Intl.DateTimeFormatOptions, on: number | string) =>
    new Intl.DateTimeFormat(t.intl, { ...options, timeZone: "UTC" }).format(new Date(on));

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
          {say({ month: "long", year: "numeric" }, first)}
        </span>
        {arrow(-1, v.previousMonth)}
        {arrow(1, v.nextMonth)}
      </div>
      <div className={styles.week} aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i}>{say({ weekday: v.weekday }, MONDAY + i * DAY_MS)}</span>
        ))}
      </div>
      <div key={first} className={styles.week}>
        {/* The first of the month, under its own day of the week. */}
        {Array.from({ length: blanks }, (_, n) => (
          <span key={n} />
        ))}
        {days.map(({ iso, day, today, open }) => (
          <label key={iso} className={styles.day} data-today={today || undefined}>
            <input
              type="radio"
              name="day"
              value={iso}
              checked={iso === date}
              disabled={!open}
              onChange={() => onPick(iso)}
              className="visually-hidden"
              aria-label={longDate(iso, t.intl) + (today ? v.todayMark : "")}
            />
            <span aria-hidden="true">{day}</span>
          </label>
        ))}
      </div>
      <input type="hidden" name="date" value={date} />
      {error && (
        <p id="date-error" className={field.fieldError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
