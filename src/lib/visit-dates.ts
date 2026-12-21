/**
 * The days a site visit can be asked for: from tomorrow to the end of the
 * second month after, by Dubai's calendar wherever the visitor is, and never a
 * Sunday (Shivanshu, 2026-12-20). The calendar draws these months and the
 * server checks a date against the same ones, so the two cannot disagree.
 *
 * Only the days: a person confirms every visit by phone, so a day here is one
 * that can be asked for, not one that is free.
 */
export type VisitDay = {
  /** YYYY-MM-DD, as it is stored and sent. */
  iso: string;
  day: number;
  today: boolean;
  open: boolean;
};

export type VisitMonth = {
  /** The first of the month, YYYY-MM-DD. */
  first: string;
  /** Empty places before it in a week that starts on Monday. */
  blanks: number;
  days: VisitDay[];
};

const MONTHS_SHOWN = 3;
const SUNDAY = 0;

/** A date as YYYY-MM-DD, which is how Canada writes one. */
const DUBAI = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" });

// Dates alone, with no hour, are counted in UTC, where every day has 24 hours.
const utc = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day));
const isoOf = (date: Date) => date.toISOString().slice(0, 10);
const isOpen = (date: Date, today: string) => isoOf(date) > today && date.getUTCDay() !== SUNDAY;

export function visitMonths(now: Date): VisitMonth[] {
  const today = DUBAI.format(now);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  // The month of the first day there is to pick, which on a month's last day
  // is the next one. Tomorrow, or the day after it when tomorrow is a Sunday.
  const tomorrow = utc(y, m - 1, d + 1);
  const first = isOpen(tomorrow, today) ? tomorrow : utc(y, m - 1, d + 2);

  return Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const start = utc(first.getUTCFullYear(), first.getUTCMonth() + i, 1);
    const length = utc(start.getUTCFullYear(), start.getUTCMonth() + 1, 0).getUTCDate();
    return {
      first: isoOf(start),
      blanks: (start.getUTCDay() + 6) % 7,
      days: Array.from({ length }, (_, n) => {
        const date = utc(start.getUTCFullYear(), start.getUTCMonth(), n + 1);
        const iso = isoOf(date);
        return { iso, day: n + 1, today: iso === today, open: isOpen(date, today) };
      }),
    };
  });
}

/** Whether a site visit can be asked for on this day. */
export function canVisitOn(iso: string, now: Date): boolean {
  return visitMonths(now).some((month) => month.days.some((day) => day.iso === iso && day.open));
}

/** A day in words, in the page's language: "Tuesday 22 December 2026". */
export function longDate(iso: string, intl: string): string {
  return new Intl.DateTimeFormat(intl, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}
