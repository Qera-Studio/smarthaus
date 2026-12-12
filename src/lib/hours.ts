/**
 * Opening hours: stored once in Sanity as days and 24-hour times
 * (siteSettings.contact.hours), shown in the footer as a line of copy and
 * given to search engines as OpeningHoursSpecification. One source, so the two
 * cannot disagree (SEO System §9: schema matches what the page shows).
 */
import { ui } from "../content/ui";
import type { Locale } from "./locale";

/** schema.org's day names, which are also how the Studio stores them. */
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type Hours = { days: readonly Weekday[]; opens: string; closes: string };

const DUBAI = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dubai",
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Whether the business is open at `now`, in Dubai's time wherever the reader
 * is: the chat box's switch, in the browser and again on the server before a
 * message is sent. Opens inclusive, closes exclusive. Public holidays are not
 * in the hours field, so they count as open.
 */
export function isOpen({ days, opens, closes }: Hours, now: Date): boolean {
  const { day, time } = inDubai(now);
  return days.includes(day) && opens <= time && time < closes;
}

/**
 * When the business next opens after `now`, by Dubai's calendar: `inDays` 0
 * is later today, 1 tomorrow. Null when no day is open at all.
 */
export function reopens(
  { days, opens }: Hours,
  now: Date,
): { inDays: number; day: Weekday } | null {
  const { day, time } = inDubai(now);
  const today = WEEKDAYS.indexOf(day);
  for (let inDays = time < opens ? 0 : 1; inDays <= 7; inDays++) {
    const next = WEEKDAYS[(today + inDays) % 7]!;
    if (days.includes(next)) return { inDays, day: next };
  }
  return null;
}

function inDubai(now: Date): { day: Weekday; time: string } {
  const parts = DUBAI.formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return { day: part("weekday") as Weekday, time: `${part("hour")}:${part("minute")}` };
}

/** "09:00" as "9am", "18:30" as "6:30pm"; in Arabic "9 صباحًا". */
export function clock(hhmm: string, locale: Locale = "en"): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const hour = h % 12 || 12;
  return ui(locale).clock(hour, m ? `:${String(m).padStart(2, "0")}` : "", h < 12);
}

/**
 * "Monday to Saturday, 9am to 6pm". A run of consecutive days is shown as its
 * ends; any other set is listed, in week order. In Arabic, "من الاثنين إلى
 * السبت، من 9 صباحًا إلى 6 مساءً".
 */
export function formatHours(
  {
    days,
    opens,
    closes,
  }: {
    days: readonly Weekday[];
    opens: string;
    closes: string;
  },
  locale: Locale = "en",
): string {
  const t = ui(locale);
  const index = [...new Set(days.map((day) => WEEKDAYS.indexOf(day)))].sort((a, b) => a - b);
  const run = index.length > 2 && index.every((d, i) => i === 0 || d === index[i - 1]! + 1);
  const named = index.map((d) => t.days[WEEKDAYS[d]!]);
  const span = run ? t.dayRange(named[0]!, named.at(-1)!) : named.join(t.listSeparator);
  return t.hours(span, clock(opens, locale), clock(closes, locale));
}
