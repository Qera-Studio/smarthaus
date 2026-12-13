import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { clock, formatHours, isOpen, reopens, WEEKDAYS } from "../hours";

/**
 * The opening hours as the footer shows them. One field in Sanity feeds both
 * this line and the business's structured data, so the formatting is the only
 * thing that can make them disagree.
 */
describe("clock", () => {
  it.each([
    ["09:00", "9am"],
    ["18:00", "6pm"],
    ["00:00", "12am"],
    ["12:00", "12pm"],
    ["12:30", "12:30pm"],
    ["09:05", "9:05am"],
    ["23:59", "11:59pm"],
  ])("reads %s as %s", (hhmm, shown) => {
    expect(clock(hhmm)).toBe(shown);
  });
});

describe("formatHours", () => {
  const hours = (days: (typeof WEEKDAYS)[number][]) => ({ days, opens: "09:00", closes: "18:00" });

  it("shows the seeded hours as Shivanshu gave them", () => {
    expect(
      formatHours(hours(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])),
    ).toBe("Monday to Saturday, 9am to 6pm");
  });

  it("shows a run of days by its ends, in week order whatever the stored order", () => {
    expect(formatHours(hours(["Friday", "Thursday", "Wednesday"]))).toBe(
      "Wednesday to Friday, 9am to 6pm",
    );
  });

  it("lists days that are not a run, and a run of two", () => {
    expect(formatHours(hours(["Monday", "Wednesday", "Friday"]))).toBe(
      "Monday, Wednesday, Friday, 9am to 6pm",
    );
    expect(formatHours(hours(["Saturday", "Sunday"]))).toBe("Saturday, Sunday, 9am to 6pm");
  });

  it("names a single day, and a whole week by its ends", () => {
    expect(formatHours(hours(["Sunday"]))).toBe("Sunday, 9am to 6pm");
    expect(formatHours(hours([...WEEKDAYS]))).toBe("Monday to Sunday, 9am to 6pm");
  });

  it("counts a day picked twice once", () => {
    expect(formatHours(hours(["Monday", "Monday", "Tuesday", "Wednesday"]))).toBe(
      "Monday to Wednesday, 9am to 6pm",
    );
  });
});

describe("hours in Arabic", () => {
  const hours = (days: (typeof WEEKDAYS)[number][], opens = "09:00", closes = "18:00") => ({
    days,
    opens,
    closes,
  });

  it.each([
    ["09:00", "9 صباحًا"],
    ["18:00", "6 مساءً"],
    ["00:00", "12 صباحًا"],
    ["12:00", "12 مساءً"],
    ["12:30", "12:30 مساءً"],
    ["09:05", "9:05 صباحًا"],
  ])("reads %s as %s, in Western digits", (hhmm, shown) => {
    expect(clock(hhmm, "ar")).toBe(shown);
  });

  it("shows the seeded hours as a run of days, from the first to the last", () => {
    expect(
      formatHours(
        hours(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
        "ar",
      ),
    ).toBe("من الاثنين إلى السبت، من 9 صباحًا إلى 6 مساءً");
  });

  it("lists days that are not a run with the Arabic comma, in week order", () => {
    expect(formatHours(hours(["Thursday", "Monday"]), "ar")).toBe(
      "الاثنين، الخميس، من 9 صباحًا إلى 6 مساءً",
    );
  });

  it("names every day of the week in Arabic", () => {
    const named = WEEKDAYS.map((day) => formatHours(hours([day]), "ar").split("،")[0]);
    expect(named).toEqual([
      "الاثنين",
      "الثلاثاء",
      "الأربعاء",
      "الخميس",
      "الجمعة",
      "السبت",
      "الأحد",
    ]);
  });

  it("is still English when no language is given", () => {
    expect(formatHours(hours(["Monday", "Tuesday", "Wednesday"]))).toBe(
      "Monday to Wednesday, 9am to 6pm",
    );
  });
});

/**
 * The chat box's switch. Dubai is UTC+4 all year, so each instant below is
 * written in UTC and named by its Dubai time. The seeded hours: Monday to
 * Saturday, 9am to 6pm.
 */
describe("isOpen", () => {
  const seeded = {
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const,
    opens: "09:00",
    closes: "18:00",
  };
  // 2026-12-14 is a Monday, 2026-12-19 a Saturday, 2026-12-20 a Sunday.
  it.each([
    ["Monday 9:00, the minute it opens", "2026-12-14T05:00:00Z", true],
    ["Monday 8:59, a minute before", "2026-12-14T04:59:00Z", false],
    ["Monday 17:59, the last open minute", "2026-12-14T13:59:00Z", true],
    ["Monday 18:00, the minute it closes", "2026-12-14T14:00:00Z", false],
    ["Monday noon", "2026-12-14T08:00:00Z", true],
    ["Saturday 10:30", "2026-12-19T06:30:00Z", true],
    ["Sunday noon, a day it is closed", "2026-12-20T08:00:00Z", false],
    ["Monday 00:30 Dubai, still Sunday in UTC", "2026-12-13T20:30:00Z", false],
    ["Sunday 23:30 UTC, already Monday 3:30 in Dubai", "2026-12-13T23:30:00Z", false],
    ["Monday 2:00 UTC, 6:00 in Dubai", "2026-12-14T02:00:00Z", false],
  ])("%s: %s is %s", (_name, instant, open) => {
    expect(isOpen(seeded, new Date(instant))).toBe(open);
  });

  it("reads Dubai's clock, not the machine's: the same instant is one answer everywhere", () => {
    // 05:30 UTC is 09:30 in Dubai: open, though it is before nine in London.
    expect(isOpen(seeded, new Date("2026-12-14T05:30:00Z"))).toBe(true);
  });

  it("takes any set of days, not only a run", () => {
    const split = { days: ["Sunday", "Wednesday"] as const, opens: "10:00", closes: "12:00" };
    expect(isOpen(split, new Date("2026-12-20T07:00:00Z"))).toBe(true); // Sunday 11:00
    expect(isOpen(split, new Date("2026-12-16T06:00:00Z"))).toBe(true); // Wednesday 10:00
    expect(isOpen(split, new Date("2026-12-15T07:00:00Z"))).toBe(false); // Tuesday 11:00
  });

  it("is shut on a day with no days at all", () => {
    expect(
      isOpen({ days: [], opens: "00:00", closes: "23:59" }, new Date("2026-12-14T08:00:00Z")),
    ).toBe(false);
  });

  it("compares minutes, so half-hour times work", () => {
    const halves = { days: ["Monday"] as const, opens: "09:30", closes: "17:30" };
    expect(isOpen(halves, new Date("2026-12-14T05:29:00Z"))).toBe(false); // 9:29
    expect(isOpen(halves, new Date("2026-12-14T05:30:00Z"))).toBe(true); // 9:30
    expect(isOpen(halves, new Date("2026-12-14T13:29:00Z"))).toBe(true); // 17:29
    expect(isOpen(halves, new Date("2026-12-14T13:30:00Z"))).toBe(false); // 17:30
  });
});

describe("reopens", () => {
  const seeded = {
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const,
    opens: "09:00",
    closes: "18:00",
  };
  // 2026-12-14 is a Monday, 2026-12-19 a Saturday, 2026-12-20 a Sunday.
  it.each([
    ["Monday 7:00, before opening: later today", "2026-12-14T03:00:00Z", 0, "Monday"],
    ["Monday 8:59, a minute before: still today", "2026-12-14T04:59:00Z", 0, "Monday"],
    ["Monday 9:00, open now: the next opening is tomorrow's", "2026-12-14T05:00:00Z", 1, "Tuesday"],
    ["Monday 19:00, after closing: tomorrow", "2026-12-14T15:00:00Z", 1, "Tuesday"],
    ["Saturday 19:00: Sunday is shut, so Monday", "2026-12-19T15:00:00Z", 2, "Monday"],
    ["Sunday noon, a shut day: tomorrow, Monday", "2026-12-20T08:00:00Z", 1, "Monday"],
    ["Sunday 23:30 UTC, already Monday 3:30 in Dubai: today", "2026-12-13T23:30:00Z", 0, "Monday"],
  ])("%s", (_name, instant, inDays, day) => {
    expect(reopens(seeded, new Date(instant))).toEqual({ inDays, day });
  });

  it("reads Dubai's calendar for a visitor anywhere: 23:00 in London is 3am the next day", () => {
    // Saturday 23:00 UTC is Sunday 3:00 in Dubai, so Monday is tomorrow, not in two days.
    expect(reopens(seeded, new Date("2026-12-19T23:00:00Z"))).toEqual({
      inDays: 1,
      day: "Monday",
    });
  });

  it("waits a whole week for the one open day, once it has passed", () => {
    const once = { days: ["Monday"] as const, opens: "09:00", closes: "18:00" };
    expect(reopens(once, new Date("2026-12-14T10:00:00Z"))).toEqual({
      inDays: 7,
      day: "Monday",
    });
  });

  it("is null when no day is open", () => {
    expect(reopens({ days: [], opens: "09:00", closes: "18:00" }, new Date())).toBeNull();
  });
});

/**
 * The hours the site settings hold, walked one minute at a time through a
 * Dubai week from Monday midnight (Sunday 20:00 UTC). Each minute is named by
 * counting from that start, not by a formatter, so the names cannot share a
 * mistake with the code.
 */
describe("the seeded hours, minute by minute through a Dubai week", () => {
  const { hours } = SITE_SETTINGS.contact;
  const MONDAY = Date.parse("2026-12-13T20:00:00Z");
  const pad = (n: number) => String(n).padStart(2, "0");
  const week = Array.from({ length: 7 * 24 * 60 }, (_, minute) => ({
    at: new Date(MONDAY + minute * 60_000),
    name: `${WEEKDAYS[Math.floor(minute / 1440)]} ${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`,
  }));
  /** The first minute, and every minute whose answer differs from the one before. */
  const changes = (answer: (at: Date) => unknown) => {
    const said = week.map(({ at }) => JSON.stringify(answer(at)));
    return week.flatMap(({ name }, i) => (said[i] === said[i - 1] ? [] : [`${name} ${said[i]}`]));
  };

  it("opens at 9:00 and closes at 18:00 sharp, Monday to Saturday, and never on Sunday", () => {
    expect(changes((at) => isOpen(hours, at))).toEqual([
      "Monday 00:00 false",
      ...["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].flatMap((day) => [
        `${day} 09:00 true`,
        `${day} 18:00 false`,
      ]),
    ]);
  });

  it("names the next opening: today until 9:00, then the next open day, past Sunday", () => {
    const next = (inDays: number, day: string) => JSON.stringify({ inDays, day });
    expect(changes((at) => reopens(hours, at))).toEqual([
      `Monday 00:00 ${next(0, "Monday")}`,
      `Monday 09:00 ${next(1, "Tuesday")}`,
      `Tuesday 00:00 ${next(0, "Tuesday")}`,
      `Tuesday 09:00 ${next(1, "Wednesday")}`,
      `Wednesday 00:00 ${next(0, "Wednesday")}`,
      `Wednesday 09:00 ${next(1, "Thursday")}`,
      `Thursday 00:00 ${next(0, "Thursday")}`,
      `Thursday 09:00 ${next(1, "Friday")}`,
      `Friday 00:00 ${next(0, "Friday")}`,
      `Friday 09:00 ${next(1, "Saturday")}`,
      `Saturday 00:00 ${next(0, "Saturday")}`,
      `Saturday 09:00 ${next(2, "Monday")}`,
      `Sunday 00:00 ${next(1, "Monday")}`,
    ]);
  });
});

/**
 * A runner whose own zone is not Dubai's. Jest cannot move the process's zone
 * once it runs, and the machine these tests are written on is in Dubai, where
 * reading the machine's clock gives the right answer by luck. So the two
 * places a clock falls back to the machine's zone, Intl's default and a Date's
 * local getters, are moved to Honolulu (UTC-10, no summer time), and the
 * module is loaded again under them. There Dubai's Monday 9:00 is Sunday 19:00.
 */
describe("hours on a runner in Honolulu", () => {
  const { hours } = SITE_SETTINGS.contact;
  const Format = Intl.DateTimeFormat;
  let here: typeof import("../hours");

  beforeEach(async () => {
    jest
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(
        (locales, options) => new Format(locales, { timeZone: "Pacific/Honolulu", ...options }),
      );
    for (const [local, utc] of [
      ["getDay", "getUTCDay"],
      ["getHours", "getUTCHours"],
      ["getMinutes", "getUTCMinutes"],
    ] as const) {
      jest.spyOn(Date.prototype, local).mockImplementation(function (this: Date) {
        return new Date(this.getTime() - 10 * 3_600_000)[utc]();
      });
    }
    await jest.isolateModulesAsync(async () => {
      here = await import("../hours");
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("is open at Dubai's Monday 9:00, though it is Sunday evening here", () => {
    expect(here.isOpen(hours, new Date("2026-12-14T05:00:00Z"))).toBe(true);
  });

  it("is shut at Dubai's Sunday midnight, though it is Saturday morning here", () => {
    expect(here.isOpen(hours, new Date("2026-12-19T20:00:00Z"))).toBe(false);
  });

  it("names Dubai's Monday after Dubai's Saturday evening, not this morning", () => {
    expect(here.reopens(hours, new Date("2026-12-19T15:00:00Z"))).toEqual({
      inDays: 2,
      day: "Monday",
    });
  });
});
