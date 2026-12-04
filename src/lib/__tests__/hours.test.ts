import { clock, formatHours, WEEKDAYS } from "../hours";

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
