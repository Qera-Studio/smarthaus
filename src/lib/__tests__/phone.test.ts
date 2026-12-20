import { displayPhone, formatPhone, normalisePhone, UAE_PHONE } from "../phone";
import * as schema from "../contact-schema";

describe("formatPhone", () => {
  it.each([
    ["5", "5"],
    ["50", "50"],
    ["501", "50 1"],
    ["50123", "50 123"],
    ["501234567", "50 123 4567"],
    ["0501234567", "050 123 4567"],
    ["05", "05"],
    ["50-123-4567", "50 123 4567"],
    // Again over its own answer, as each keystroke does.
    ["50 123 4567", "50 123 4567"],
    ["50 123 45678", "50 123 45678"],
  ])("groups %s as %s", (typed, shown) => {
    expect(formatPhone(typed)).toBe(shown);
    expect(formatPhone(shown)).toBe(shown);
  });

  it.each(["", "0", "+971501234567", "971 50 123 4567", "00971501234567", "04 123 4567", "abc"])(
    "leaves %p as it was typed",
    (typed) => {
      expect(formatPhone(typed)).toBe(typed);
    },
  );

  it("never changes which number it is", () => {
    for (const typed of ["501234567", "0501234567", "+971 50 123 4567", "00971501234567"])
      expect(normalisePhone(formatPhone(typed))).toBe("+971501234567");
  });
});

describe("displayPhone", () => {
  it.each(["501234567", "050 123 4567", "+971501234567", "00971 50 123 4567"])(
    "reads %s back one way",
    (typed) => {
      expect(displayPhone(typed)).toBe("+971 50 123 4567");
    },
  );

  it("shows a number that is not a UAE mobile as it was typed", () => {
    expect(displayPhone(" 50 12 ")).toBe("50 12");
    expect(displayPhone("+44 7700 900123")).toBe("+44 7700 900123");
    expect(displayPhone("")).toBe("");
  });
});

it("is the rule the server checks with, not a copy of it", () => {
  expect(schema.normalisePhone).toBe(normalisePhone);
  expect(schema.UAE_PHONE).toBe(UAE_PHONE);
});
