import { ui } from "../../content/ui";
import { schemasFor } from "../contact-schema";
import { LOCALES } from "../locale";
import { checkVisit } from "../visit-check";
import { VISIT_FIELDS, VISIT_START, VISIT_STEPS, type VisitValues } from "../visit-fields";

/**
 * The browser's look over a step. The server's schema is the one that counts,
 * so what matters here is that the two agree: the same slip, in the same
 * words, and nothing refused in the browser that the server would have taken.
 */

// A Wednesday, noon in Dubai: the next day can be asked for, the Sunday not.
const NOW = new Date("2026-12-09T08:00:00Z");
beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

const GOOD: VisitValues = {
  ...VISIT_START,
  name: "Amal Haddad",
  phone: "050 123 4567",
  community: "Palm Jumeirah",
  date: "2026-12-10",
};
const e = ui("en").formErrors;
const check = (over: Partial<VisitValues> = {}, fields = VISIT_FIELDS) =>
  checkVisit(fields, { ...GOOD, ...over }, NOW, e);

/** The server's answer to the same values, as the form posts them. */
const served = (over: Partial<VisitValues>, locale: "en" | "ar" = "en") => {
  const result = schemasFor(locale).visitSchema.safeParse({ ...GOOD, ...over });
  const errors: Record<string, string> = {};
  for (const { path, message } of result.error?.issues ?? []) errors[String(path[0])] ??= message;
  return errors;
};

describe("checkVisit", () => {
  it("passes the four answers that are required, and everything else left out", () => {
    expect(check()).toEqual({});
  });

  it("asks for each of the four in its own words", () => {
    expect(checkVisit(VISIT_FIELDS, VISIT_START, NOW, e)).toEqual({
      name: e.nameMissing,
      phone: e.phoneMissing,
      community: e.communityMissing,
      date: e.dateMissing,
    });
  });

  it("looks only at the step in hand", () => {
    const [about, address, property, visit] = VISIT_STEPS.map(({ fields }) =>
      Object.keys(checkVisit(fields, VISIT_START, NOW, e)),
    );
    expect(about).toEqual(["name", "phone"]);
    expect(address).toEqual(["community"]);
    expect(property).toEqual([]);
    expect(visit).toEqual(["date"]);
  });

  it("takes spaces alone for nothing", () => {
    expect(check({ name: "   ", community: "\t", phone: "  ", email: " " })).toEqual({
      name: e.nameMissing,
      phone: e.phoneMissing,
      community: e.communityMissing,
    });
  });

  it("tells a number that is missing from one that is wrong", () => {
    expect(check({ phone: "+44 7700 900123" })).toEqual({ phone: e.phoneInvalid });
    expect(check({ phone: "050 123" })).toEqual({ phone: e.phoneInvalid });
  });

  it("tells a day that is missing from one that cannot be asked for", () => {
    expect(check({ date: "" })).toEqual({ date: e.dateMissing });
    // A Sunday, today, and a day past the calendar's last month.
    for (const date of ["2026-12-13", "2026-12-09", "2027-03-01"])
      expect(check({ date })).toEqual({ date: e.dateInvalid });
  });

  describe.each(LOCALES)("beside the server's schema, in %s", (locale) => {
    const words = ui(locale).formErrors;
    const SLIPS: Partial<VisitValues>[] = [
      {},
      { name: "" },
      { name: "  " },
      { phone: "" },
      { phone: "04 123 4567" },
      { phone: "971501234567" },
      { email: "amal" },
      { email: "amal@haddad" },
      { email: " amal@haddad.ae " },
      { community: "" },
      { date: "" },
      { date: "2026-12-13" },
      { date: "tomorrow" },
      { name: "", phone: "1", community: " ", email: "x", date: "" },
    ];

    it.each(SLIPS.map((slip) => [JSON.stringify(slip), slip] as const))(
      "says of %s exactly what the server says",
      (_said, slip) => {
        expect(checkVisit(VISIT_FIELDS, { ...GOOD, ...slip }, NOW, words)).toEqual(
          served(slip, locale),
        );
      },
    );
  });
});

describe("visitSchema", () => {
  const { visitSchema } = schemasFor("en");

  it("turns everything left out into nothing, and the number into one form", () => {
    expect(visitSchema.parse({ ...GOOD, email: "", organisation: " " })).toEqual({
      name: "Amal Haddad",
      phone: "+971501234567",
      email: undefined,
      organisation: undefined,
      emirate: "Dubai",
      community: "Palm Jumeirah",
      unit: undefined,
      street: undefined,
      propertyType: undefined,
      stage: undefined,
      automation: "Not sure yet",
      date: "2026-12-10",
      time: "Any time",
    });
  });

  it("takes a group nobody touched, which posts nothing at all", () => {
    const result = visitSchema.safeParse({ ...GOOD, propertyType: null, stage: null });
    expect(result.success).toBe(true);
  });

  it("asks for the day when none was posted", () => {
    const result = visitSchema.safeParse({ ...GOOD, date: null });
    expect(result.error?.issues.map(({ message }) => message)).toEqual([e.dateMissing]);
  });

  it.each(["emirate", "propertyType", "stage", "automation", "time"] as const)(
    "refuses a choice of %s the form never offered",
    (field) => {
      expect(served({ [field]: "Something else entirely" })).toEqual({ [field]: e.choiceInvalid });
    },
  );

  it.each(["organisation", "unit", "street"] as const)("holds %s to its length", (field) => {
    expect(served({ [field]: "x".repeat(120) })).toEqual({});
    expect(served({ [field]: "x".repeat(121) })).toEqual({ [field]: e.tooLong(120) });
  });

  it("checks the day as the request arrives, not as the page was opened", () => {
    expect(served({ date: "2026-12-10" })).toEqual({});
    jest.setSystemTime(new Date("2026-12-10T08:00:00Z"));
    expect(served({ date: "2026-12-10" })).toEqual({ date: e.dateInvalid });
    jest.setSystemTime(NOW);
  });
});
