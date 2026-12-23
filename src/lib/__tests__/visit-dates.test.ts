import { canVisitOn, longDate, visitMonths, type VisitMonth } from "../visit-dates";

/** Noon in Dubai on a date: 08:00 UTC, since Dubai is UTC+4 all year. */
const noon = (iso: string) => new Date(`${iso}T08:00:00Z`);
const open = (months: VisitMonth[]) =>
  months.flatMap((month) => month.days.filter((day) => day.open).map((day) => day.iso));
const day = (months: VisitMonth[], iso: string) =>
  months.flatMap((month) => month.days).find((d) => d.iso === iso);

describe("the days a site visit can be asked for", () => {
  it("shows this month and the two after it", () => {
    expect(visitMonths(noon("2026-12-09")).map((m) => m.first)).toEqual([
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
    ]);
  });

  it("starts tomorrow: today and every day before it are shut", () => {
    const months = visitMonths(noon("2026-12-09"));
    expect(open(months)[0]).toBe("2026-12-10");
    expect(day(months, "2026-12-09")).toEqual({
      iso: "2026-12-09",
      day: 9,
      today: true,
      open: false,
    });
    expect(day(months, "2026-12-01")?.open).toBe(false);
  });

  it("marks one day as today", () => {
    const today = visitMonths(noon("2026-12-09"))
      .flatMap((m) => m.days)
      .filter((d) => d.today);
    expect(today.map((d) => d.iso)).toEqual(["2026-12-09"]);
  });

  it("shuts every Sunday, and no other day of the week", () => {
    const months = visitMonths(noon("2026-12-09"));
    const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
    const after = months.flatMap((m) => m.days).filter((d) => d.iso > "2026-12-09");
    const shut = after.filter((d) => !d.open);
    expect(shut.length).toBeGreaterThan(10);
    expect(shut.every((d) => weekday(d.iso) === 0)).toBe(true);
    expect(new Set(after.filter((d) => d.open).map((d) => weekday(d.iso)))).toEqual(
      new Set([1, 2, 3, 4, 5, 6]),
    );
  });

  it("goes by Dubai's calendar, wherever the visitor is", () => {
    // 21:00 UTC on the 9th is 01:00 on the 10th in Dubai, so the 10th is
    // today there and the 11th is the first day to ask for.
    const months = visitMonths(new Date("2026-12-09T21:00:00Z"));
    expect(day(months, "2026-12-10")?.today).toBe(true);
    expect(open(months)[0]).toBe("2026-12-11");
    // A minute before Dubai's midnight, it is still the 9th.
    expect(open(visitMonths(new Date("2026-12-09T19:59:00Z")))[0]).toBe("2026-12-10");
  });

  it("lays each month on a week that starts on Monday", () => {
    // 1 December 2026 is a Tuesday, 1 January 2027 a Friday, 1 February a Monday.
    expect(visitMonths(noon("2026-12-09")).map((m) => m.blanks)).toEqual([1, 4, 0]);
    // 1 November 2026 is a Sunday, the week's last day.
    expect(visitMonths(noon("2026-11-09"))[0]?.blanks).toBe(6);
  });

  it("has every day of each month, in a leap February too", () => {
    expect(visitMonths(noon("2026-12-09")).map((m) => m.days.length)).toEqual([31, 31, 28]);
    expect(visitMonths(noon("2028-02-10"))[0]?.days.at(-1)?.iso).toBe("2028-02-29");
  });

  it("opens on the month of the first day there is to pick", () => {
    // On a month's last day nothing is left of it.
    expect(visitMonths(noon("2026-12-31")).map((m) => m.first)).toEqual([
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
    ]);
    // Saturday 30 January 2027: the 31st is a Sunday, so nothing is left either.
    expect(visitMonths(noon("2027-01-30"))[0]?.first).toBe("2027-02-01");
    // The day before that, the Saturday itself is still open.
    expect(visitMonths(noon("2027-01-29"))[0]?.first).toBe("2027-01-01");
  });
});

describe("canVisitOn, the server's check", () => {
  const now = noon("2026-12-09");

  it("takes exactly the days the calendar offers", () => {
    const months = visitMonths(now);
    for (const d of months.flatMap((m) => m.days)) expect(canVisitOn(d.iso, now)).toBe(d.open);
    expect(open(months).at(-1)).toBe("2027-02-27");
  });

  it.each([
    ["a day past the last month shown", "2027-03-01"],
    ["a year ago", "2025-12-10"],
    ["a day no month has", "2027-02-30"],
    ["a date written another way", "10/12/2026"],
    ["a time as well", "2026-12-10T10:00"],
    ["nothing", ""],
    ["words", "tomorrow"],
  ])("refuses %s", (_, value) => {
    expect(canVisitOn(value, now)).toBe(false);
  });
});

describe("a day in words", () => {
  // Engines differ on the comma after the weekday; nothing else may.
  it("is the day that was asked for, wherever it is read", () => {
    expect(longDate("2026-12-22", "en-GB").replace(",", "")).toBe("Tuesday 22 December 2026");
    expect(longDate("2027-01-01", "en-GB").replace(",", "")).toBe("Friday 1 January 2027");
  });

  it("is in Arabic with Western digits on an Arabic page", () => {
    const said = longDate("2026-12-22", "ar-AE-u-nu-latn");
    expect(said).toMatch(/الثلاثاء/);
    expect(said).toMatch(/22 ديسمبر/);
    expect(said).toMatch(/2026/);
  });
});
