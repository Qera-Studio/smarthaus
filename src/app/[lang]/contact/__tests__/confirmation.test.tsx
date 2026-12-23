// The confirmation a visitor sees after a successful send. It promises a reply
// within 6 hours, and that alone (Shivanshu, 2026-12-21).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ContactForm } from "../ContactForm";
import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";
import { NEW_TAB } from "../../../../lib/contact";

/** The form's labels, consent wording and number, as the pages pass them. */
const FORM = {
  copy: CONTACT_PAGE.form,
  consent: CONSENT_COPY.form,
  whatsapp: SITE_SETTINGS.contact.whatsapp,
};

const submitEnquiry = jest.fn();

jest.mock("../actions", () => ({
  submitEnquiry: (...args: unknown[]) => submitEnquiry(...args),
}));

async function submit() {
  const form = document.querySelector("form")!;
  await act(async () => {
    fireEvent.submit(form);
  });
}

const NADIA = { status: "ok", name: "Nadia", phone: "+971501234567" };
/** Sends the form, the server answering `state`, and finds what it said. */
async function send(state: object, role: "status" | "alert" = "status") {
  submitEnquiry.mockResolvedValue(state);
  render(<ContactForm {...FORM} />);
  await submit();
  return screen.findByRole(role);
}

describe("the confirmation", () => {
  beforeEach(() => {
    submitEnquiry.mockReset();
  });

  it("says we will call or message, on the number given, within 6 hours", async () => {
    const status = await send(NADIA);
    expect(status).toHaveTextContent(
      "Thanks, Nadia. We’ll call or message you on +971501234567 within 6 hours.",
    );
  });

  it("never promises a call alone, since six hours can fall at night", async () => {
    const status = await send(NADIA);
    expect(status.textContent).not.toMatch(/We’ll call you/);
  });

  it("promises 6 hours and no other time, and no business hours to wait for", async () => {
    // "Within the hour" was withdrawn on 2026-10-02. Six hours is the one time
    // Shivanshu has confirmed (2026-12-21), for every website enquiry.
    const status = await send(NADIA);
    expect(status.textContent!.match(/within[^.]*|minutes|business|usually/gi)).toEqual([
      "within 6 hours",
    ]);
  });

  it("reads naturally without a name or number, as after a caught bot", async () => {
    // The honeypot answers with an empty name and phone.
    const status = await send({ status: "ok", name: "", phone: "" });
    expect(status).toHaveTextContent("Thanks. We’ll reply within 6 hours.");
  });

  it("keeps the name and number it repeats out of session recordings", async () => {
    // The privacy policy promises that what is typed into a form is never
    // recorded. The confirmation shows it again as page text, outside the
    // masked form, so it carries Clarity's mask itself: with the project's
    // masking relaxed, nothing else would hide it.
    const status = await send(NADIA);
    expect(status).toHaveTextContent("Nadia");
    expect(status).toHaveAttribute("data-clarity-mask", "true");
    // Nothing that repeats them sits outside it.
    for (const node of Array.from(document.body.querySelectorAll("*"))) {
      if (status.contains(node) || node.contains(status)) continue;
      expect(node.textContent).not.toMatch(/Nadia|501234567/);
    }
  });
});

describe("the lead, as the analytics hear it", () => {
  // lib/lead-events.ts says what is sent; this pins that the form says it,
  // once, and only for a send that went.
  const clarity = jest.fn();
  const gtag = jest.fn();

  beforeEach(() => {
    submitEnquiry.mockReset();
    clarity.mockReset();
    gtag.mockReset();
    window.clarity = clarity;
    window.gtag = gtag;
  });

  afterEach(() => {
    delete window.clarity;
    delete window.gtag;
  });

  const leads = () => clarity.mock.calls.filter(([, name]) => name === "lead_sent");

  it("counts a sent enquiry from the contact page once, as the contact page's", async () => {
    await send(NADIA);
    expect(leads()).toHaveLength(1);
    expect(clarity).toHaveBeenCalledWith("set", "lead_source", "contact_form");
    expect(gtag).toHaveBeenCalledWith("event", "generate_lead", { lead_source: "contact_form" });
  });

  it("counts nothing for a send that failed or a form that needs correcting", async () => {
    await send({ status: "failed", values: {} }, "alert");
    submitEnquiry.mockResolvedValue({
      status: "invalid",
      fieldErrors: { name: "Enter your name" },
      values: {},
    });
    await submit();
    expect(leads()).toHaveLength(0);
    expect(gtag).not.toHaveBeenCalled();
  });

  it("never passes on what was typed", async () => {
    await send(NADIA);
    expect(JSON.stringify([clarity.mock.calls, gtag.mock.calls])).not.toMatch(/Nadia|501234567/);
  });
});

describe("a refused or failed send", () => {
  beforeEach(() => {
    submitEnquiry.mockReset();
  });

  it("says a rate-limited send was not sent, asks for a few minutes, and offers WhatsApp", async () => {
    const alert = await send({ status: "failed", reason: "rate-limited", values: {} }, "alert");
    expect(alert).toHaveTextContent(
      `Several enquiries have come from here in the last few minutes, so this one was not sent. Try again in a few minutes. Message us on WhatsApp${NEW_TAB} and we’ll pick it up there.`,
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps the plain failure copy when the send itself failed", async () => {
    const alert = await send({ status: "failed", values: {} }, "alert");
    expect(alert).toHaveTextContent(
      `That didn’t send. Message us on WhatsApp${NEW_TAB} and we’ll pick it up there.`,
    );
    expect(alert).not.toHaveTextContent("few minutes");
  });

  it("refills what was typed after a refusal, so nothing has to be retyped", async () => {
    await send(
      {
        status: "failed",
        reason: "rate-limited",
        values: { name: "Nadia", phone: "0501234567", message: "Two villas" },
      },
      "alert",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("Nadia");
    expect(screen.getByLabelText("Phone (UAE mobile)")).toHaveValue("0501234567");
  });
});
