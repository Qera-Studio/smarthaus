/**
 * @jest-environment node
 */

/**
 * The send path. Resend is mocked, so this never touches the network and needs
 * no API key — what it guards is the wiring around the send: that a rejected
 * send surfaces as "failed" rather than a false confirmation, and that the
 * lead's own address becomes the reply-to.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const send = jest.fn();

// The action reads the client's address for the rate limit. Every call gets a
// fresh one unless a test pins it, so the limiter never leaks between tests.
let pinnedIp: string | undefined;
let ipCounter = 0;
jest.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-forwarded-for": pinnedIp ?? `198.51.100.${(ipCounter += 1) % 250}, 10.0.0.1`,
    }),
}));

jest.mock("resend", () => ({
  Resend: jest.fn(() => ({ emails: { send } })),
}));

// The real file system, watched, so the sink's order of writes can be checked.
jest.mock("node:fs/promises", () => {
  const actual = jest.requireActual<typeof import("node:fs/promises")>("node:fs/promises");
  return { ...actual, writeFile: jest.fn(actual.writeFile), rename: jest.fn(actual.rename) };
});

// Imported after the mock is registered, since the action pulls in Resend.
import { submitEnquiry, submitHeroLead, submitShortEnquiry, submitVisit } from "../actions";
import { LEGAL } from "../../../../../sanity/seed/legal";
import { getDoc } from "../../../../sanity/fetch";
import { HONEYPOT_FIELD, INTERESTS } from "../../../../lib/contact-schema";
import { LOCALE_FIELD } from "../../../../lib/contact-fields";
import { ui } from "../../../../content/ui";
import type { ContactState } from "../state";
import { enquiryDedupe } from "../../../../lib/dedupe";

const PRIVACY_POLICY_VERSION = LEGAL.privacy.version!;

// These tests send the same enquiry over and over, which the duplicate guard
// would rightly swallow after the first. Each starts with it empty; the guard's
// own behaviour is asserted in its own describe below and in dedupe.test.ts.
beforeEach(() => enquiryDedupe.clear());

const initial: ContactState = { status: "idle" };

/** A payload that clears the schema, so only delivery is under test. */
function validForm(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("name", "Nadia Rahman");
  // Written in the local form, so the email below also proves normalisation.
  data.set("phone", "0501234567");
  data.set("email", "nadia@example.com");
  data.set("message", "Two villas in Al Barari.");
  data.set("interest", INTERESTS[3]);
  for (const [key, value] of Object.entries(overrides)) data.set(key, value);
  return data;
}

describe("enquiry delivery", () => {
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterAll(() => {
    process.env = env;
  });

  it("sends the lead and confirms", async () => {
    const result = await submitEnquiry(initial, validForm());

    expect(result.status).toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);

    const payload = send.mock.calls[0][0];
    expect(payload.from).toBe("Smarthaus enquiries <leads@smarthaus.ae>");
    expect(payload.to).toBe("contact@mapletech.ae");
    expect(payload.subject).toBe("New enquiry — Nadia Rahman");
    expect(payload.replyTo).toBe("nadia@example.com");
    // Normalised from the local 05… form the fixture posted.
    expect(payload.text).toContain("+971501234567");
  });

  it("omits reply-to when no email was given", async () => {
    const form = validForm();
    form.delete("email");

    await submitEnquiry(initial, form);

    expect(send.mock.calls[0][0]).not.toHaveProperty("replyTo");
  });

  /**
   * The one that matters. Resend reports failure in the payload instead of
   * rejecting, so without the explicit error check the lead sees a confirmation
   * for an email that was never sent.
   */
  it("reports failure when resend rejects the send", async () => {
    send.mockResolvedValue({
      data: null,
      error: { name: "validation_error", message: "domain is not verified" },
    });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const result = await submitEnquiry(initial, validForm());

    expect(result.status).toBe("failed");
  });

  it.each(["RESEND_API_KEY", "LEAD_EMAIL", "LEAD_FROM_EMAIL"])(
    "reports failure rather than sending when %s is missing",
    async (key) => {
      delete process.env[key];
      jest.spyOn(console, "error").mockImplementation(() => {});

      const result = await submitEnquiry(initial, validForm());

      expect(result.status).toBe("failed");
      expect(send).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["throws", () => send.mockRejectedValue(new Error("re_secret_key"))],
    [
      "is refused",
      () =>
        send.mockResolvedValue({ data: null, error: { name: "auth", message: "re_secret_key" } }),
    ],
  ])("logs why a send that %s failed, and never tells the browser", async (_, fail) => {
    fail();
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});

    const result = await submitEnquiry(initial, validForm());

    expect(result.status).toBe("failed");
    expect(JSON.stringify(result)).not.toContain("re_secret_key");
    expect(String(logged.mock.calls[0]?.[1])).toContain("re_secret_key");
  });

  it("names every field that needs another look at once, one message each", async () => {
    // An empty phone breaks two rules; the visitor is told the first.
    const form = validForm({ name: "   ", phone: "", email: "nope" });
    form.delete("interest");

    const result = await submitEnquiry(initial, form);

    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors).toEqual({
      name: "Add your name so we know who we're calling.",
      phone: "Add a phone number so we can call you back.",
      email: "Check the email address.",
      interest: ui("en").formErrors.interestMissing,
    });
    expect(send).not.toHaveBeenCalled();
  });

  /**
   * A validation error must cost the visitor a correction, never their typing.
   * Losing a filled form on a bad phone number is how an enquiry is abandoned.
   */
  it("hands back what was typed when validation fails", async () => {
    const form = validForm({ phone: "not a phone", community: "Al Barari" });

    const result = await submitEnquiry(initial, form);

    expect(result.status).toBe("invalid");
    if (result.status !== "invalid") throw new Error("unreachable");

    expect(result.values.name).toBe("Nadia Rahman");
    expect(result.values.community).toBe("Al Barari");
    expect(result.values.message).toBe("Two villas in Al Barari.");
    // The raw string, not a normalised one — the visitor sees what they typed.
    expect(result.values.phone).toBe("not a phone");
  });

  it("hands back what was typed when the send fails", async () => {
    send.mockResolvedValue({ data: null, error: { name: "api_error", message: "down" } });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const result = await submitEnquiry(initial, validForm());

    expect(result.status).toBe("failed");
    if (result.status !== "failed") throw new Error("unreachable");
    expect(result.values.name).toBe("Nadia Rahman");
  });

  it("answers a filled honeypot with the success shape and sends nothing", async () => {
    const result = await submitEnquiry(initial, validForm({ [HONEYPOT_FIELD]: "bot" }));

    expect(result).toEqual({ status: "ok", name: "", phone: "" });
    expect(send).not.toHaveBeenCalled();
  });

  it("checks the honeypot before validation, so a bot learns nothing from errors", async () => {
    const result = await submitEnquiry(
      initial,
      validForm({ [HONEYPOT_FIELD]: "bot", name: "", phone: "", interest: "" }),
    );

    expect(result).toEqual({ status: "ok", name: "", phone: "" });
    expect(send).not.toHaveBeenCalled();
  });

  it("treats a whitespace-only honeypot as empty, so autofill spaces do not eat a lead", async () => {
    const result = await submitEnquiry(initial, validForm({ [HONEYPOT_FIELD]: "   " }));

    expect(result).toMatchObject({ status: "ok", name: "Nadia Rahman" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  // A browser's autofill filled it once, and nothing said an enquiry was lost.
  it.each([
    ["contact", submitEnquiry],
    ["hero", submitHeroLead],
    ["visit", submitVisit],
  ] as const)(
    "logs that the %s form's honeypot was filled, and nothing typed",
    async (form, submit) => {
      const logged = jest.spyOn(console, "info").mockImplementation(() => {});
      await submit(initial, validForm({ [HONEYPOT_FIELD]: "Rahman Interiors" }));
      expect(logged.mock.calls).toEqual([[JSON.stringify({ event: "honeypot", form })]]);
      logged.mockClear();
      await submit(initial, validForm({ [HONEYPOT_FIELD]: "" }));
      expect(logged).not.toHaveBeenCalled();
      logged.mockRestore();
    },
  );
});

/** The lead email's plain-text body from the one send a test made. */
function sentText(): string {
  expect(send).toHaveBeenCalledTimes(1);
  return send.mock.calls[0][0].text as string;
}

/** The value printed after a label in the lead email, trimmed. */
function field(text: string, label: string): string | undefined {
  const line = text.split("\n").find((candidate) => candidate.startsWith(`${label}:`));
  return line?.slice(label.length + 1).trim();
}

describe("the record in the lead email", () => {
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    process.env = env;
  });

  // No form has a tick box since 2026-12-20 (Shivanshu), so there is no yes or
  // no to keep: whoever reads the inbox is told what the details may be for.
  const PURPOSE =
    "Use these details to answer this enquiry only. The visitor was not asked about marketing, so send none.";

  it("says what the details may be used for, and that nobody was asked about marketing", async () => {
    await submitEnquiry(initial, validForm());
    expect(sentText().split("\n")).toContain(PURPOSE);
  });

  it("claims no tick, no yes and no consent", async () => {
    await submitEnquiry(initial, validForm());
    expect(sentText()).not.toMatch(/tick|consent|yes/i);
  });

  it("says the same on the short form", async () => {
    const form = new FormData();
    form.set("name", "James Carter");
    form.set("phone", "+971 50 123 4567");
    await submitShortEnquiry(initial, form);
    const text = sentText();
    expect(text.split("\n")).toContain(PURPOSE);
    expect(field(text, "Privacy policy at the time")).toBe(PRIVACY_POLICY_VERSION);
  });

  // A page opened before the boxes went still posts them, and so can anyone.
  it.each(["on", "true"])(
    "takes a tick posted as %j for nothing, and still sends",
    async (value) => {
      const result = await submitEnquiry(
        initial,
        validForm({ contactConsent: value, marketingConsent: value }),
      );
      expect(result.status).toBe("ok");
      const text = sentText();
      expect(text.split("\n")).toContain(PURPOSE);
      expect(text).not.toMatch(/tick|consent/i);
    },
  );

  it("names the privacy policy in force when it was sent", async () => {
    await submitEnquiry(initial, validForm());
    expect(field(sentText(), "Privacy policy at the time")).toBe(PRIVACY_POLICY_VERSION);
  });

  it("reads that version from the published policy in Sanity", async () => {
    const seed = jest.requireActual("../../../../../sanity/seed") as {
      seedDoc: (id: string) => object;
    };
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "legal-privacy" ? { ...seed.seedDoc(id), version: "0.6.0" } : seed.seedDoc(id),
      );
    try {
      await submitEnquiry(initial, validForm());
      expect(field(sentText(), "Privacy policy at the time")).toBe("0.6.0");
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("says the policy has no version rather than inventing one", async () => {
    const seed = jest.requireActual("../../../../../sanity/seed") as {
      seedDoc: (id: string) => Record<string, unknown>;
    };
    jest.mocked(getDoc).mockImplementation(async (id: string) => {
      if (id !== "legal-privacy") return seed.seedDoc(id);
      const { version: _version, ...rest } = seed.seedDoc(id);
      void _version;
      return rest;
    });
    try {
      await submitEnquiry(initial, validForm());
      expect(field(sentText(), "Privacy policy at the time")).toBe("unversioned");
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("still sends the lead when the policy cannot be read, and says why the version is missing", async () => {
    jest.mocked(getDoc).mockRejectedValueOnce(new Error("Sanity is down"));
    const result = await submitEnquiry(initial, validForm());
    expect(result.status).toBe("ok");
    expect(field(sentText(), "Privacy policy at the time")).toBe(
      "unknown (content unavailable when sent)",
    );
  });

  it("stamps the send time in UTC ISO form", async () => {
    jest.useFakeTimers({ now: new Date("2026-09-26T09:15:00.000Z") });
    await submitEnquiry(initial, validForm());
    expect(field(sentText(), "Sent at")).toBe("2026-09-26T09:15:00.000Z");
  });

  it("keeps it after the message, so a long message cannot bury it", async () => {
    await submitEnquiry(initial, validForm({ message: "Line one\nLine two\nLine three" }));
    const text = sentText();
    expect(text.indexOf(PURPOSE)).toBeGreaterThan(text.indexOf("Line three"));
  });

  it("keeps the message's own lines, posted as a browser posts them", async () => {
    await submitEnquiry(initial, validForm({ message: "Line one\r\n\r\nLine three" }));
    expect(sentText()).toContain("Message:\nLine one\n\nLine three\n");
  });
});

describe("submitShortEnquiry", () => {
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterAll(() => {
    process.env = env;
  });

  function shortForm(overrides: Record<string, string> = {}): FormData {
    const data = new FormData();
    data.set("name", "James Carter");
    data.set("phone", "050 123 4567");
    data.set("email", "james@example.com");
    data.set("message", "A villa on the Palm.");
    for (const [key, value] of Object.entries(overrides)) data.set(key, value);
    return data;
  }

  it("sends a valid short enquiry and confirms with the normalised phone", async () => {
    const result = await submitShortEnquiry(initial, shortForm());
    expect(result).toEqual({ status: "ok", name: "James Carter", phone: "+971501234567" });
    expect(sentText()).toContain("Phone:     +971501234567");
  });

  it("needs no interest", async () => {
    const result = await submitShortEnquiry(initial, shortForm());
    expect(result.status).toBe("ok");
    expect(sentText()).toContain("Interest:  not given");
  });

  it("sends with only name and phone, the two required fields", async () => {
    const form = new FormData();
    form.set("name", "James Carter");
    form.set("phone", "0501234567");
    const result = await submitShortEnquiry(initial, form);
    expect(result.status).toBe("ok");
    const text = sentText();
    expect(text).toContain("Email:     not given");
    expect(text).toContain("Community: not given");
    expect(send.mock.calls[0][0]).not.toHaveProperty("replyTo");
  });

  it.each([
    ["name", "", "Add your name so we know who we're calling."],
    ["name", "   ", "Add your name so we know who we're calling."],
    ["phone", "", "Add a phone number so we can call you back."],
    ["phone", "+44 20 7946 0000", "Please enter a valid UAE mobile number."],
    ["email", "not-an-email", "Check the email address."],
  ])("refuses %s=%j with the field's own message", async (key, value, message) => {
    const result = await submitShortEnquiry(initial, shortForm({ [key]: value }));
    expect(result.status).toBe("invalid");
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors).toEqual({ [key]: message });
    expect(send).not.toHaveBeenCalled();
  });

  it("reports every failing field at once, one message each", async () => {
    const result = await submitShortEnquiry(
      initial,
      shortForm({ name: "", phone: "", email: "nope" }),
    );
    expect(result.status).toBe("invalid");
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(Object.keys(result.fieldErrors).sort()).toEqual(["email", "name", "phone"]);
  });

  it("keeps the first issue when a field fails more than one rule", async () => {
    // An empty phone fails min(1) before the format refinement is reached.
    const result = await submitShortEnquiry(initial, shortForm({ phone: "" }));
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors.phone).toBe("Add a phone number so we can call you back.");
  });

  it("hands back what was typed when validation fails", async () => {
    const result = await submitShortEnquiry(initial, shortForm({ phone: "12" }));
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.values.name).toBe("James Carter");
    expect(result.values.phone).toBe("12");
    expect(result.values.message).toBe("A villa on the Palm.");
  });

  it("answers a filled honeypot with the success shape and sends nothing", async () => {
    const result = await submitShortEnquiry(initial, shortForm({ [HONEYPOT_FIELD]: "bot" }));
    expect(result).toEqual({ status: "ok", name: "", phone: "" });
    expect(send).not.toHaveBeenCalled();
  });

  // A browser's autofill filled it once, and nothing said an enquiry was lost.
  it.each([
    ["contact", submitEnquiry],
    ["short", submitShortEnquiry],
    ["hero", submitHeroLead],
    ["visit", submitVisit],
  ] as const)(
    "logs that the %s form's was filled, and nothing that was typed",
    async (form, submit) => {
      const logged = jest.spyOn(console, "info").mockImplementation(() => {});
      await submit(initial, validForm({ [HONEYPOT_FIELD]: "Rahman Interiors" }));
      expect(logged.mock.calls).toEqual([[JSON.stringify({ event: "honeypot", form })]]);
      logged.mockClear();
      await submit(initial, validForm({ [HONEYPOT_FIELD]: "" }));
      expect(logged).not.toHaveBeenCalled();
      logged.mockRestore();
    },
  );

  it("treats a whitespace-only honeypot as empty, so autofill spaces do not eat a lead", async () => {
    const result = await submitShortEnquiry(initial, shortForm({ [HONEYPOT_FIELD]: "   " }));
    expect(result.status).toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("checks the honeypot before validation, so a bot learns nothing from errors", async () => {
    const result = await submitShortEnquiry(
      initial,
      shortForm({ [HONEYPOT_FIELD]: "bot", name: "", phone: "" }),
    );
    expect(result.status).toBe("ok");
  });

  it("reports failure when Resend rejects the send", async () => {
    send.mockResolvedValue({ data: null, error: { name: "api_error", message: "down" } });
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await submitShortEnquiry(initial, shortForm());
    expect(result.status).toBe("failed");
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("reports failure when the send throws", async () => {
    send.mockRejectedValue(new Error("socket hang up"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await submitShortEnquiry(initial, shortForm());
    expect(result.status).toBe("failed");
  });

  it.each(["RESEND_API_KEY", "LEAD_EMAIL", "LEAD_FROM_EMAIL"])(
    "reports failure without sending when %s is missing",
    async (key) => {
      delete process.env[key];
      jest.spyOn(console, "error").mockImplementation(() => {});
      const result = await submitShortEnquiry(initial, shortForm());
      expect(result.status).toBe("failed");
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("never puts the error detail in what the browser receives", async () => {
    send.mockResolvedValue({ data: null, error: { name: "auth", message: "re_secret_key" } });
    jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await submitShortEnquiry(initial, shortForm());
    expect(JSON.stringify(result)).not.toContain("re_secret_key");
  });

  it("addresses the email from the configured sender to the lead mailbox", async () => {
    await submitShortEnquiry(initial, shortForm());
    const payload = send.mock.calls[0][0];
    expect(payload.from).toBe("Smarthaus enquiries <leads@smarthaus.ae>");
    expect(payload.to).toBe("contact@mapletech.ae");
    expect(payload.subject).toBe("New enquiry — James Carter");
    expect(payload.replyTo).toBe("james@example.com");
  });
});

describe("the e2e mail sink", () => {
  const env = process.env;
  let dir: string;

  beforeEach(() => {
    jest.clearAllMocks();
    dir = mkdtempSync(join(tmpdir(), "mail-sink-"));
    process.env = { ...env };
    // Start from neither switch, whatever the shell running Jest has set.
    delete process.env.PLAYWRIGHT;
    delete process.env.E2E_MAIL_SINK;
    delete process.env.RESEND_API_KEY;
    delete process.env.LEAD_EMAIL;
    delete process.env.LEAD_FROM_EMAIL;
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  afterAll(() => {
    process.env = env;
  });

  const written = () =>
    readdirSync(dir).map((file) => JSON.parse(readFileSync(join(dir, file), "utf8")));

  it("writes the email to the sink instead of sending it, under Playwright", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    const result = await submitEnquiry(initial, validForm());
    expect(result.status).toBe("ok");
    expect(send).not.toHaveBeenCalled();
    const [email] = written();
    expect(email.subject).toBe("New enquiry — Nadia Rahman");
    expect(email.replyTo).toBe("nadia@example.com");
    expect(email.text).toContain("Phone:     +971501234567");
    expect(email.text).toContain("Use these details to answer this enquiry only.");
  });

  it("writes each email whole before a reader can see it: a name the reader skips, then a rename to .json", async () => {
    // Parallel e2e workers read the sink while others write to it; a .json
    // file caught half-written failed lead-email.spec.ts on 2026-12-12.
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    await submitEnquiry(initial, validForm());
    const { writeFile, rename } = jest.requireMock<{
      writeFile: jest.Mock;
      rename: jest.Mock;
    }>("node:fs/promises");
    const [[draft]] = writeFile.mock.calls as [[string]];
    expect(draft).not.toMatch(/\.json$/);
    expect(rename).toHaveBeenCalledWith(draft, expect.stringMatching(/\.json$/));
    expect(readdirSync(dir)).toEqual([expect.stringMatching(/\.json$/)]);
  });

  it("works without any Resend configuration, so local e2e needs no keys", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    const result = await submitEnquiry(initial, validForm());
    expect(result.status).toBe("ok");
    expect(written()).toHaveLength(1);
  });

  it("records the configured addresses when they are set", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    process.env.LEAD_EMAIL = "contact@mapletech.ae";
    process.env.LEAD_FROM_EMAIL = "leads@smarthaus.ae";
    await submitEnquiry(initial, validForm());
    const [email] = written();
    expect(email.to).toBe("contact@mapletech.ae");
    expect(email.from).toBe("Smarthaus enquiries <leads@smarthaus.ae>");
  });

  it("is ignored without PLAYWRIGHT, so a stray sink setting cannot divert a real lead", async () => {
    process.env.E2E_MAIL_SINK = dir;
    process.env.RESEND_API_KEY = "re_test";
    process.env.LEAD_EMAIL = "contact@mapletech.ae";
    process.env.LEAD_FROM_EMAIL = "leads@smarthaus.ae";
    await submitEnquiry(initial, validForm());
    expect(send).toHaveBeenCalledTimes(1);
    expect(written()).toHaveLength(0);
  });

  it("is ignored unless PLAYWRIGHT is exactly '1'", async () => {
    process.env.PLAYWRIGHT = "true";
    process.env.E2E_MAIL_SINK = dir;
    process.env.RESEND_API_KEY = "re_test";
    process.env.LEAD_EMAIL = "contact@mapletech.ae";
    process.env.LEAD_FROM_EMAIL = "leads@smarthaus.ae";
    await submitEnquiry(initial, validForm());
    expect(send).toHaveBeenCalledTimes(1);
    expect(written()).toHaveLength(0);
  });

  it("sends for real under Playwright when no sink is set, as the delivery job does", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.RESEND_API_KEY = "re_test";
    process.env.LEAD_EMAIL = "contact@mapletech.ae";
    process.env.LEAD_FROM_EMAIL = "leads@smarthaus.ae";
    await submitEnquiry(initial, validForm());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("creates the sink directory if it does not exist yet", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = join(dir, "nested", "mail");
    await submitEnquiry(initial, validForm());
    expect(readdirSync(join(dir, "nested", "mail"))).toHaveLength(1);
  });

  it("gives every email its own file, even when several arrive at once", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    await Promise.all(
      Array.from({ length: 5 }, (_, i) => submitEnquiry(initial, validForm({ name: `Lead ${i}` }))),
    );
    expect(
      written()
        .map((email) => email.subject)
        .sort(),
    ).toEqual(["Lead 0", "Lead 1", "Lead 2", "Lead 3", "Lead 4"].map((n) => `New enquiry — ${n}`));
  });

  it("writes the short form's email too, with what the details are for", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    const form = new FormData();
    form.set("name", "James Carter");
    form.set("phone", "0501234567");
    await submitShortEnquiry(initial, form);
    const [email] = written();
    expect(email.text).toContain("Use these details to answer this enquiry only.");
    expect(email).not.toHaveProperty("replyTo");
  });

  it("writes nothing for a caught bot or an invalid submission", async () => {
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    await submitEnquiry(initial, validForm({ [HONEYPOT_FIELD]: "bot" }));
    await submitEnquiry(initial, validForm({ phone: "nope" }));
    expect(written()).toHaveLength(0);
  });

  it("reports failure when the sink cannot be written, like any failed send", async () => {
    process.env.PLAYWRIGHT = "1";
    // A file where the directory should be: mkdir fails.
    const blocker = join(dir, "blocker");
    writeFileSync(blocker, "");
    process.env.E2E_MAIL_SINK = join(blocker, "mail");
    jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await submitEnquiry(initial, validForm());
    expect(result.status).toBe("failed");
  });
});

describe("the send rate limit", () => {
  const env = process.env;

  // Five DIFFERENT enquiries. Identical ones are one send by design (the
  // duplicate guard), so they would never reach the ceiling this is about.
  const nth = (i: number) => validForm({ message: `Enquiry ${i}` });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    delete process.env.PLAYWRIGHT;
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterEach(() => {
    pinnedIp = undefined;
  });

  afterAll(() => {
    process.env = env;
  });

  it("sends five from one client, then refuses the sixth without sending it", async () => {
    pinnedIp = "203.0.113.50";
    const results = [];
    for (let i = 0; i < 6; i += 1) results.push(await submitEnquiry(initial, nth(i)));
    expect(results.map((r) => r.status)).toEqual(["ok", "ok", "ok", "ok", "ok", "failed"]);
    expect(send).toHaveBeenCalledTimes(5);
    expect(results[5]).toMatchObject({ status: "failed", reason: "rate-limited" });
  });

  it("hands back what was typed when it refuses", async () => {
    pinnedIp = "203.0.113.51";
    for (let i = 0; i < 5; i += 1) await submitEnquiry(initial, nth(i));
    const refused = await submitEnquiry(initial, validForm({ community: "Al Barari" }));
    if (refused.status !== "failed") throw new Error("unreachable");
    expect(refused.values.name).toBe("Nadia Rahman");
    expect(refused.values.community).toBe("Al Barari");
  });

  it("counts the short form against the same ceiling: both fill one inbox", async () => {
    pinnedIp = "203.0.113.52";
    for (let i = 0; i < 5; i += 1) await submitEnquiry(initial, nth(i));
    const form = new FormData();
    form.set("name", "James Carter");
    form.set("phone", "0501234567");
    expect(await submitShortEnquiry(initial, form)).toMatchObject({ reason: "rate-limited" });
  });

  it("counts the hero's field against the same ceiling: every form fills one inbox", async () => {
    pinnedIp = "203.0.113.59";
    for (let i = 0; i < 5; i += 1) await submitEnquiry(initial, nth(i));
    expect(await submitHeroLead(initial, validForm())).toMatchObject({ reason: "rate-limited" });
    expect(send).toHaveBeenCalledTimes(5);
  });

  // On the Worker, Cloudflare's binding is the ceiling every isolate shares
  // (src/lib/rate-limit.ts, sharedLimitAllows).
  describe("with Cloudflare's shared ceiling", () => {
    const CONTEXT = Symbol.for("__cloudflare-context__");
    const limit = jest.fn<Promise<{ success: boolean }>, [{ key: string }]>();
    const world = globalThis as unknown as Record<symbol, unknown>;

    beforeEach(() => {
      world[CONTEXT] = { env: { FORM_LIMIT: { limit } } };
    });

    afterEach(() => {
      delete world[CONTEXT];
      limit.mockReset();
    });

    it("refuses a send it refuses, without sending it, and keeps what was typed", async () => {
      pinnedIp = "203.0.113.60";
      limit.mockResolvedValue({ success: false });
      const refused = await submitEnquiry(initial, nth(0));
      expect(refused).toMatchObject({ status: "failed", reason: "rate-limited" });
      expect(send).not.toHaveBeenCalled();
      expect(limit).toHaveBeenCalledWith({ key: "203.0.113.60" });
      if (refused.status !== "failed") throw new Error("unreachable");
      expect(refused.values.name).toBe("Nadia Rahman");
    });

    it("sends what it allows", async () => {
      limit.mockResolvedValue({ success: true });
      expect(await submitEnquiry(initial, nth(0))).toMatchObject({ status: "ok" });
      expect(send).toHaveBeenCalledTimes(1);
    });

    it("is not asked once the in-memory limit has refused", async () => {
      pinnedIp = "203.0.113.61";
      limit.mockResolvedValue({ success: true });
      for (let i = 0; i < 6; i += 1) await submitEnquiry(initial, nth(i));
      expect(limit).toHaveBeenCalledTimes(5);
    });
  });

  it("does not count failed validations, so typos never lock a visitor out", async () => {
    pinnedIp = "203.0.113.53";
    for (let i = 0; i < 10; i += 1) await submitEnquiry(initial, validForm({ phone: "nope" }));
    expect((await submitEnquiry(initial, validForm())).status).toBe("ok");
  });

  it("does not count honeypot catches, which never send", async () => {
    pinnedIp = "203.0.113.54";
    for (let i = 0; i < 10; i += 1) {
      await submitEnquiry(initial, validForm({ [HONEYPOT_FIELD]: "bot" }));
    }
    expect((await submitEnquiry(initial, validForm())).status).toBe("ok");
  });

  it("still answers a bot with the success shape, even over the limit", async () => {
    pinnedIp = "203.0.113.55";
    for (let i = 0; i < 5; i += 1) await submitEnquiry(initial, nth(i));
    const bot = await submitEnquiry(initial, validForm({ [HONEYPOT_FIELD]: "bot" }));
    expect(bot).toEqual({ status: "ok", name: "", phone: "" });
  });

  it("keeps other clients sending while one is refused", async () => {
    pinnedIp = "203.0.113.56";
    for (let i = 0; i < 6; i += 1) await submitEnquiry(initial, nth(i));
    pinnedIp = "203.0.113.57";
    expect((await submitEnquiry(initial, validForm())).status).toBe("ok");
  });

  it("does not log a refusal as a delivery failure", async () => {
    pinnedIp = "203.0.113.58";
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 6; i += 1) await submitEnquiry(initial, nth(i));
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("the send timeout", () => {
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    delete process.env.PLAYWRIGHT;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    process.env = env;
  });

  it("gives up after eight seconds and shows the fallback, with the typing kept", async () => {
    send.mockReturnValue(new Promise(() => {}));
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const pending = submitEnquiry(initial, validForm());
    await jest.advanceTimersByTimeAsync(8_000);
    const result = await pending;
    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      expect(result.values.name).toBe("Nadia Rahman");
      expect(result.reason).toBeUndefined();
    }
    expect(String(logged.mock.calls[0]?.[1])).toContain("did not answer within 8000ms");
  });

  it("is still waiting just before the ceiling", async () => {
    send.mockReturnValue(new Promise(() => {}));
    jest.spyOn(console, "error").mockImplementation(() => {});
    let settled = false;
    void submitEnquiry(initial, validForm()).then(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(7_999);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
  });

  it("confirms a send that answers in time, and leaves no timer behind", async () => {
    send.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ data: { id: "x" }, error: null }), 3_000),
        ),
    );
    const pending = submitEnquiry(initial, validForm());
    await jest.advanceTimersByTimeAsync(3_000);
    expect((await pending).status).toBe("ok");
    expect(jest.getTimerCount()).toBe(0);
  });

  it("clears the timer when the send fails fast, too", async () => {
    send.mockResolvedValue({ data: null, error: { name: "api_error", message: "down" } });
    jest.spyOn(console, "error").mockImplementation(() => {});
    expect((await submitEnquiry(initial, validForm())).status).toBe("failed");
    expect(jest.getTimerCount()).toBe(0);
  });

  it("does not apply to the e2e sink, which never calls Resend", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mail-sink-"));
    process.env.PLAYWRIGHT = "1";
    process.env.E2E_MAIL_SINK = dir;
    jest.useRealTimers();
    expect((await submitEnquiry(initial, validForm())).status).toBe("ok");
    expect(send).not.toHaveBeenCalled();
    rmSync(dir, { recursive: true, force: true });
    delete process.env.E2E_MAIL_SINK;
  });
});

describe("the duplicate guard", () => {
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    delete process.env.PLAYWRIGHT;
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterEach(() => {
    pinnedIp = undefined;
    jest.restoreAllMocks();
  });

  afterAll(() => {
    process.env = env;
  });

  it("sends an identical enquiry once, and confirms both", async () => {
    const first = await submitEnquiry(initial, validForm());
    const again = await submitEnquiry(initial, validForm());
    expect(send).toHaveBeenCalledTimes(1);
    expect(first).toEqual({ status: "ok", name: "Nadia Rahman", phone: "+971501234567" });
    expect(again).toEqual(first);
  });

  it("delivers a corrected enquiry, which is a new lead", async () => {
    await submitEnquiry(initial, validForm());
    await submitEnquiry(initial, validForm({ message: "Three villas in Al Barari." }));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("treats the phone as the schema does: 050 and +97150 are the same lead", async () => {
    await submitEnquiry(initial, validForm({ phone: "0501234567" }));
    await submitEnquiry(initial, validForm({ phone: "+971501234567" }));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("guards an enquiry with only what it must have", async () => {
    const least = () => {
      const form = validForm();
      for (const optional of ["email", "message"]) form.delete(optional);
      return form;
    };
    await submitEnquiry(initial, least());
    expect((await submitEnquiry(initial, least())).status).toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("guards the short form too", async () => {
    const short = () => {
      const form = new FormData();
      form.set("name", "James Carter");
      form.set("phone", "0501234567");
      return form;
    };
    await submitShortEnquiry(initial, short());
    expect((await submitShortEnquiry(initial, short())).status).toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends two identical submissions in flight at once only once, and confirms both", async () => {
    let release!: () => void;
    send.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: { id: "sent" }, error: null });
        }),
    );
    const a = submitEnquiry(initial, validForm());
    const b = submitEnquiry(initial, validForm());
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    const results = await Promise.all([a, b]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
  });

  it("fails both when the one send they share fails, so neither is told it arrived", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    let fail!: () => void;
    send.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          fail = () => resolve({ data: null, error: { name: "x", message: "down" } });
        }),
    );
    const a = submitEnquiry(initial, validForm());
    const b = submitEnquiry(initial, validForm());
    await new Promise((resolve) => setTimeout(resolve, 0));
    fail();
    const results = await Promise.all([a, b]);
    expect(results.map((r) => r.status)).toEqual(["failed", "failed"]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("delivers the retry after a failed send", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    send.mockResolvedValueOnce({ data: null, error: { name: "x", message: "down" } });
    expect((await submitEnquiry(initial, validForm())).status).toBe("failed");
    expect((await submitEnquiry(initial, validForm())).status).toBe("ok");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("sends the same enquiry again once two minutes have passed", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(9_000_000);
    await submitEnquiry(initial, validForm());
    now.mockReturnValue(9_000_000 + 120_000);
    await submitEnquiry(initial, validForm());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("does not spend the send allowance on a duplicate", async () => {
    pinnedIp = "203.0.113.90";
    await submitEnquiry(initial, validForm({ message: "Enquiry 0" }));
    for (let i = 0; i < 6; i += 1)
      await submitEnquiry(initial, validForm({ message: "Enquiry 0" }));
    // Four more distinct enquiries: five sends in all, the ceiling exactly.
    const rest = [];
    for (let i = 1; i <= 4; i += 1) {
      rest.push(await submitEnquiry(initial, validForm({ message: `Enquiry ${i}` })));
    }
    expect(rest.map((r) => r.status)).toEqual(["ok", "ok", "ok", "ok"]);
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("still refuses a duplicate's new twin once the allowance is spent", async () => {
    pinnedIp = "203.0.113.91";
    for (let i = 0; i < 5; i += 1) await submitEnquiry(initial, validForm({ message: `E ${i}` }));
    // A duplicate of a sent one is answered from the guard, not refused...
    expect((await submitEnquiry(initial, validForm({ message: "E 0" }))).status).toBe("ok");
    // ...while a sixth distinct enquiry is refused.
    expect(await submitEnquiry(initial, validForm({ message: "E 5" }))).toMatchObject({
      status: "failed",
      reason: "rate-limited",
    });
    expect(send).toHaveBeenCalledTimes(5);
  });
});

describe("the visitor's language", () => {
  // The form posts the page's language in a hidden field (2.1.0): the errors
  // come back in it, and the lead says which language to answer in.
  const env = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...env,
      RESEND_API_KEY: "re_test",
      LEAD_EMAIL: "contact@mapletech.ae",
      LEAD_FROM_EMAIL: "leads@smarthaus.ae",
    };
    send.mockResolvedValue({ data: { id: "sent" }, error: null });
  });

  afterAll(() => {
    process.env = env;
  });

  it("tells whoever answers that the enquiry came from the Arabic site", async () => {
    await submitEnquiry(initial, validForm({ [LOCALE_FIELD]: "ar" }));
    expect(field(sentText(), "Language")).toBe("Arabic");
  });

  it("says English for the English site", async () => {
    await submitEnquiry(initial, validForm({ [LOCALE_FIELD]: "en" }));
    expect(field(sentText(), "Language")).toBe("English");
  });

  it("says English for a form posted without the field, as a page cached before 2.1.0 would", async () => {
    await submitEnquiry(initial, validForm());
    expect(field(sentText(), "Language")).toBe("English");
  });

  it.each(["fr", "AR", "ar-AE", "", "../en", "__proto__"])(
    "believes only a language the site has, so %j is English",
    async (sent) => {
      await submitEnquiry(initial, validForm({ [LOCALE_FIELD]: sent }));
      expect(field(sentText(), "Language")).toBe("English");
    },
  );

  it("puts the language beside the interest, before the message", async () => {
    await submitEnquiry(initial, validForm({ [LOCALE_FIELD]: "ar" }));
    const lines = sentText().split("\n");
    const at = (label: string) => lines.findIndex((line) => line.startsWith(`${label}:`));
    expect(at("Language")).toBe(at("Interest") + 1);
    expect(at("Language")).toBeLessThan(at("Message"));
  });

  it("answers an Arabic page's mistakes in Arabic", async () => {
    const result = await submitEnquiry(
      initial,
      validForm({ [LOCALE_FIELD]: "ar", name: "", phone: "123", email: "nope" }),
    );
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors).toEqual({
      name: "أضف اسمك لنعرف بمن نتصل.",
      phone: "يُرجى إدخال رقم جوال إماراتي صحيح.",
      email: "تحقّق من عنوان البريد الإلكتروني.",
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("answers the short form's mistakes in Arabic too", async () => {
    const data = new FormData();
    data.set(LOCALE_FIELD, "ar");
    data.set("name", "Amal");
    // The form always posts the field, empty when left so.
    data.set("phone", "");
    const result = await submitShortEnquiry(initial, data);
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors.phone).toBe("أضف رقم هاتف لنعاود الاتصال بك.");
  });

  it("asks for the interest in Arabic", async () => {
    const data = validForm({ [LOCALE_FIELD]: "ar" });
    data.delete("interest");
    const result = await submitEnquiry(initial, data);
    if (result.status !== "invalid") throw new Error("unreachable");
    expect(result.fieldErrors).toEqual({ interest: "اختر ما تبحث عنه ليتصل بك الشخص المناسب." });
  });

  it("still catches a bot on the Arabic site, with nothing sent", async () => {
    const result = await submitEnquiry(
      initial,
      validForm({ [LOCALE_FIELD]: "ar", [HONEYPOT_FIELD]: "x" }),
    );
    expect(result).toEqual({ status: "ok", name: "", phone: "" });
    expect(send).not.toHaveBeenCalled();
  });
});
