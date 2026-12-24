import { ui } from "../../content/ui";
import { schemasFor } from "../contact-schema";
import { LOCALES } from "../locale";
import { badlyTyped, checkVisit } from "../visit-check";
import {
  EMIRATES,
  PROPERTY_TYPES,
  VISIT_FIELDS,
  VISIT_START,
  VISIT_STEPS,
  type VisitValues,
} from "../visit-fields";

// The server's schema counts; the browser's check must agree with it, slip for slip and word for word.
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
  unit: "Villa 24",
  street: "Golf Place",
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

// What every form says as a phone or email field is left (Shivanshu, 2026-12-23).
describe("badlyTyped", () => {
  it.each([
    ["phone", "", undefined],
    ["phone", "050 123 4567", undefined],
    ["phone", "+971 50 123 4567", undefined],
    ["phone", "0412", e.phoneInvalid],
    ["phone", "04 123 4567", e.phoneInvalid],
    ["email", "", undefined],
    ["email", "  amal@example.com ", undefined],
    ["email", "amal@", e.emailInvalid],
    ["email", "amal@example", e.emailInvalid],
    ["email", "amal@.com", e.emailInvalid],
  ] as const)("finds %s %p wrong for %p", (name, value, error) => {
    expect(badlyTyped(name, value, e)).toBe(error);
  });

  it("never says a field is missing: an empty one waits for Next or Send", () => {
    expect(badlyTyped("phone", "   ", e)).toBeUndefined();
    expect(badlyTyped("email", "   ", e)).toBeUndefined();
  });
});

describe("checkVisit", () => {
  it("passes the answers that are required, and everything else left out", () => {
    expect(check()).toEqual({});
  });

  it("asks for each of them in its own words", () => {
    expect(checkVisit(VISIT_FIELDS, VISIT_START, NOW, e)).toEqual({
      name: e.visitNameMissing,
      phone: e.reachMissing,
      community: e.communityMissing,
      unit: e.unitMissing,
      street: e.streetMissing,
      date: e.dateMissing,
    });
    // Six slips, six sentences: none can be taken for another's.
    const said = Object.values(checkVisit(VISIT_FIELDS, VISIT_START, NOW, e));
    expect(new Set(said).size).toBe(said.length);
  });

  it("looks only at the step in hand", () => {
    const [about, address, property, visit] = VISIT_STEPS.map(({ fields }) =>
      Object.keys(checkVisit(fields, VISIT_START, NOW, e)),
    );
    expect(about).toEqual(["name", "phone"]);
    expect(address).toEqual(["community", "unit", "street"]);
    expect(property).toEqual([]);
    expect(visit).toEqual(["date"]);
  });

  it("takes spaces alone for nothing", () => {
    const blank = { name: "   ", community: "\t", unit: " ", street: "\u00a0" };
    expect(check({ ...blank, phone: "  ", email: " " })).toEqual({
      name: e.visitNameMissing,
      phone: e.reachMissing,
      community: e.communityMissing,
      unit: e.unitMissing,
      street: e.streetMissing,
    });
  });

  // Shivanshu, 2026-12-20: one of the two, whichever the visitor would rather.
  it("is content with a phone number or an email, and checks whichever was given", () => {
    expect(check({ phone: "", email: "amal@haddad.ae" })).toEqual({});
    expect(check({ phone: "050 123 4567", email: "" })).toEqual({});
    expect(check({ phone: "050 123 4567", email: "amal@haddad.ae" })).toEqual({});
    expect(check({ phone: "", email: "amal" })).toEqual({ email: e.emailInvalid });
    // A number that is wrong is a slip, whatever is beside it.
    expect(check({ phone: "12", email: "amal@haddad.ae" })).toEqual({ phone: e.phoneInvalid });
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
      { phone: "", email: "amal@haddad.ae" },
      { phone: " ", email: " " },
      { phone: "", email: "amal" },
      { phone: "---", email: "" },
      { phone: "12", email: "amal@haddad.ae" },
      { name: "", phone: "", email: "", community: "", unit: "", street: "", date: "" },
      { community: "" },
      { unit: "" },
      { street: "" },
      { unit: " ", street: "\t" },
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
      unit: "Villa 24",
      street: "Golf Place",
      propertyType: undefined,
      stage: undefined,
      automation: "Not sure yet",
      date: "2026-12-10",
      time: "Any time",
    });
  });

  it("keeps an email alone, and says nothing of the number", () => {
    const { phone, email } = visitSchema.parse({ ...GOOD, phone: "", email: "amal@haddad.ae" });
    expect([phone, email]).toEqual([undefined, "amal@haddad.ae"]);
  });

  it("hears a payload with neither field in it as having given neither", () => {
    expect(served({ phone: null, email: null } as unknown as Partial<VisitValues>)).toEqual({
      phone: e.reachMissing,
    });
  });

  it("offers four kinds of home, and Dubai before the other emirates", () => {
    expect(PROPERTY_TYPES).toEqual(["Villa", "Townhouse", "Apartment", "Penthouse"]);
    for (const gone of ["Commercial", "Other"])
      expect(served({ propertyType: gone })).toEqual({ propertyType: e.choiceInvalid });
    expect(EMIRATES[0]).toBe("Dubai");
    expect(EMIRATES).toHaveLength(7);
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
