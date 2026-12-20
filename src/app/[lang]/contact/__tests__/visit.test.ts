/**
 * @jest-environment node
 */

/**
 * A site visit on its way to the inbox (checklist 40). Delivery, the limit and
 * the duplicate guard are the enquiry form's and are tested there
 * (delivery.test.ts); this is what a visit adds: its own schema, its own trap
 * for bots, and an email somebody can ring back from.
 */

const send = jest.fn();
let ip = 0;
jest.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": `203.0.113.${(ip += 1)}, 10.0.0.1` }),
}));
jest.mock("resend", () => ({ Resend: jest.fn(() => ({ emails: { send } })) }));

import { ui } from "../../../../content/ui";
import { HONEYPOT_FIELD, LOCALE_FIELD } from "../../../../lib/contact-fields";
import { enquiryDedupe } from "../../../../lib/dedupe";
import { longDate, visitMonths } from "../../../../lib/visit-dates";
import { VISIT_START } from "../../../../lib/visit-fields";
import { submitVisit } from "../actions";
import { INITIAL_STATE } from "../state";

/** The first two days there are to ask for, whenever this runs. */
const [DAY, OTHER_DAY] = visitMonths(new Date())
  .flatMap(({ days }) => days)
  .filter(({ open }) => open)
  .map(({ iso }) => iso) as [string, string];

function visit(over: Record<string, string> = {}): FormData {
  const data = new FormData();
  const answers = {
    ...VISIT_START,
    name: "Amal Haddad",
    phone: "050 123 4567",
    community: "Palm Jumeirah",
    unit: "Villa 24",
    street: "Golf Place",
    date: DAY,
    time: "Morning",
    [HONEYPOT_FIELD]: "",
    [LOCALE_FIELD]: "en",
    ...over,
  };
  for (const [field, value] of Object.entries(answers)) data.set(field, value);
  return data;
}
const submit = (over?: Record<string, string>) => submitVisit(INITIAL_STATE, visit(over));
const email = () =>
  send.mock.calls.at(-1)![0] as { subject: string; text: string; replyTo?: string };

const env = process.env;
beforeEach(() => {
  enquiryDedupe.clear();
  send.mockReset().mockResolvedValue({ data: { id: "sent" }, error: null });
  process.env = {
    ...env,
    RESEND_API_KEY: "re_test",
    LEAD_EMAIL: "leads@example.com",
    LEAD_FROM_EMAIL: "site@example.com",
  };
});
afterAll(() => {
  process.env = env;
});

describe("submitVisit", () => {
  it("sends one email and answers with what the confirmation says back", async () => {
    expect(await submit()).toEqual({
      status: "ok",
      name: "Amal Haddad",
      phone: "+971501234567",
      date: DAY,
      time: "Morning",
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("takes an email in place of a number, and says which of the two there is", async () => {
    expect(await submit({ phone: "", email: "amal@example.com" })).toEqual({
      status: "ok",
      name: "Amal Haddad",
      phone: "",
      email: "amal@example.com",
      date: DAY,
      time: "Morning",
    });
    const { text, replyTo } = email();
    expect(text).toMatch(/^Phone: +not given$/m);
    expect(text).toMatch(/^Email: +amal@example\.com$/m);
    expect(replyTo).toBe("amal@example.com");
  });

  it("sends nothing nobody could be answered on", async () => {
    expect(await submit({ phone: "" })).toMatchObject({
      status: "invalid",
      fieldErrors: { phone: ui("en").formErrors.reachMissing },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("says in the subject that it is a visit, and who for", async () => {
    await submit();
    expect(email().subject).toBe("Site visit — Amal Haddad");
  });

  // The email gives each answer a line of its own, so a break inside one would
  // read as another answer: a second phone number to ring, say.
  it("lets no answer write a line of its own, nor turn one round", async () => {
    const forged = "\r\nPhone:     +971500000000\u202E";
    await submit({
      organisation: `Haddad${forged}`,
      community: `Palm Jumeirah${forged}`,
      unit: `Villa 24${forged}`,
      street: `Golf Place${forged}`,
    });
    const { text } = email();
    expect(text.match(/^Phone:/gm)).toHaveLength(1);
    expect(text).toMatch(/^Phone: {5}\+971501234567$/m);
    expect(text).not.toContain("\u202E");
    expect(text).toContain("Unit:      Villa 24Phone:");
  });

  // Shivanshu, 2026-12-20: nobody can visit a home without its address. The
  // browser asks first; this is what a post that never met it is told.
  it.each([
    ["community", "communityMissing"],
    ["unit", "unitMissing"],
    ["street", "streetMissing"],
  ] as const)("refuses a visit with no %s, spaces and marks included", async (name, message) => {
    for (const nothing of ["", "   ", "\u200F\n\u202E"]) {
      expect(await submit({ [name]: nothing })).toMatchObject({
        status: "invalid",
        fieldErrors: { [name]: ui("en").formErrors[message] },
      });
    }
    // Left out of the post altogether, which no form of ours does.
    const data = visit();
    data.delete(name);
    expect(await submitVisit(INITIAL_STATE, data)).toMatchObject({ status: "invalid" });
    expect(send).not.toHaveBeenCalled();
  });

  it("puts every answer in the email, the day in words and as a date", async () => {
    await submit({
      organisation: "Haddad Interiors",
      email: "amal@example.com",
      unit: "Villa 24",
      street: "Golf Place",
      propertyType: "Villa",
      stage: "Renovation",
      automation: "Wired",
    });
    const { text, replyTo } = email();
    const lines = text.split("\n").map((line) => line.replace(/\s+/g, " "));
    expect(lines).toEqual(
      expect.arrayContaining([
        `Day: ${longDate(DAY, "en-GB")} (${DAY})`,
        "Time: Morning, 9am to 12pm",
        "Name: Amal Haddad",
        "Phone: +971501234567",
        "Email: amal@example.com",
        "Company: Haddad Interiors",
        "Emirate: Dubai",
        "Community: Palm Jumeirah",
        "Unit: Villa 24",
        "Street: Golf Place",
        "Property: Villa",
        "Stage: Renovation",
        "System: Wired",
        "Language: English",
      ]),
    );
    expect(replyTo).toBe("amal@example.com");
  });

  it("says first that nothing is booked, so nobody reads a day as agreed", async () => {
    await submit();
    expect(email().text.split("\n")[0]).toBe(
      "A site visit was asked for. Nothing is booked until you have agreed the day and time with them.",
    );
  });

  it("says what was left out, so a blank is never taken for a fault", async () => {
    await submit();
    const { text } = email();
    for (const label of ["Email", "Company", "Property", "Stage"])
      expect(text).toMatch(new RegExp(`^${label}: +not given$`, "m"));
  });

  it("has no message or interest lines: this form asks for neither", async () => {
    await submit();
    expect(email().text).not.toMatch(/^(Message|Interest):/m);
  });

  it("carries the policy in force and that no marketing was agreed to, as every lead does", async () => {
    await submit();
    expect(email().text).toMatch(/not asked about marketing/);
    expect(email().text).toMatch(/Privacy policy at the time: \S+/);
  });

  it("keeps the email in English for an Arabic visitor, and says which language to answer in", async () => {
    await submit({ [LOCALE_FIELD]: "ar" });
    const { text } = email();
    expect(text).toMatch(/Language: +Arabic/);
    expect(text).toMatch(/Time: +Morning, 9am/);
    expect(text).not.toMatch(/[\u0600-\u06ff]/);
  });

  it("answers an Arabic visitor's slip in Arabic", async () => {
    const result = await submit({ [LOCALE_FIELD]: "ar", community: "" });
    expect(result).toMatchObject({
      status: "invalid",
      fieldErrors: { community: ui("ar").formErrors.communityMissing },
    });
  });

  it("thanks a bot that fills in the trap, and drops what it sent", async () => {
    expect(await submit({ [HONEYPOT_FIELD]: "https://spam.example" })).toEqual({
      status: "ok",
      name: "",
      phone: "",
    });
    expect(send).not.toHaveBeenCalled();
  });

  describe("what comes back when it does not go", () => {
    it("is every answer that was given, with the fields that need another look", async () => {
      const result = await submit({ phone: "12", street: "Sumac Street", date: "2020-01-01" });
      expect(result).toEqual({
        status: "invalid",
        fieldErrors: {
          phone: ui("en").formErrors.phoneInvalid,
          date: ui("en").formErrors.dateInvalid,
        },
        values: expect.objectContaining({
          name: "Amal Haddad",
          phone: "12",
          street: "Sumac Street",
          community: "Palm Jumeirah",
          time: "Morning",
        }),
      });
      expect(send).not.toHaveBeenCalled();
    });

    it("is a failure, with the answers, when the email is refused", async () => {
      const spy = jest.spyOn(console, "error").mockImplementation(() => {});
      send.mockResolvedValue({ data: null, error: { name: "rate_limit", message: "no" } });
      const result = await submit({ unit: "Villa 7" });
      expect(result).toMatchObject({ status: "failed", values: { unit: "Villa 7", date: DAY } });
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  it("is sent once when it is posted twice, and again for another day", async () => {
    await submit();
    await submit();
    expect(send).toHaveBeenCalledTimes(1);
    await submit({ date: OTHER_DAY });
    expect(send).toHaveBeenCalledTimes(2);
    expect(email().text).toContain(OTHER_DAY);
  });
});
