import { act, fireEvent, render, screen } from "@testing-library/react";

import { ui } from "../../../content/ui";
import { HONEYPOT_FIELD, MAX_LENGTH } from "../../../lib/contact-fields";
import { HeroLead } from "../HeroLead";

// The hero's email field (2026-11-14) as a visitor meets it. The server decides everything,
// and hero-lead.test.ts tests that.

const submitHeroLead = jest.fn();
jest.mock("../../../app/[lang]/contact/actions", () => ({
  submitHeroLead: (...args: unknown[]) => submitHeroLead(...args),
}));

const CTA = "Book a site visit";
const mount = () => render(<HeroLead cta={CTA} />);
const OK = { status: "ok", name: "", phone: "" };
const INVALID = {
  status: "invalid",
  fieldErrors: { email: "Check the email address." },
  values: { email: "james" },
};
/** The page with the server answering `result`. */
function answering(result: unknown) {
  submitHeroLead.mockResolvedValue(result);
  return mount();
}
const field = () => screen.getByRole("textbox", { name: "Email" });

async function send(value?: string) {
  if (value !== undefined) fireEvent.change(field(), { target: { value } });
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
}

beforeEach(() => submitHeroLead.mockReset());

describe("HeroLead, as it arrives", () => {
  it("is one email field, named for a screen reader though no label shows", () => {
    mount();
    const input = field();
    expect(input).toHaveAttribute("type", "email");
    expect(input).toHaveAttribute("id", "hero-email");
    expect(input).toHaveAttribute("name", "email");
    // The design's placeholder is what is seen; the label is read.
    expect(input).toHaveAttribute("placeholder", "Enter email");
    expect(document.querySelector('label[for="hero-email"]')).toHaveClass("visually-hidden");
  });

  it("helps the browser fill it, and a phone show the right keyboard", () => {
    mount();
    expect(field()).toHaveAttribute("autocomplete", "email");
    expect(field()).toHaveAttribute("inputmode", "email");
    expect(field()).toHaveAttribute("maxlength", String(MAX_LENGTH.email));
  });

  it("sends with one button, worded from Sanity, in the same form", () => {
    mount();
    const button = screen.getByRole("button", { name: CTA });
    expect(button).toHaveAttribute("type", "submit");
    expect(button.closest("form")).toBe(field().closest("form"));
  });

  it("leaves the checking to the server, so it works without JavaScript", () => {
    mount();
    expect(document.querySelector("form")).toHaveAttribute("novalidate");
  });

  it("masks what is typed from session recording", () => {
    mount();
    expect(document.querySelector("form")).toHaveAttribute("data-clarity-mask", "true");
  });

  it("carries the honeypot, hidden from sight, AT and the tab order", () => {
    mount();
    const trap = document.querySelector<HTMLInputElement>(`input[name="${HONEYPOT_FIELD}"]`)!;
    expect(trap).toHaveAttribute("id", "hero-extra");
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap).toHaveAttribute("autocomplete", "off");
    expect(trap.closest("[aria-hidden='true']")).toHaveClass("visually-hidden");
  });

  it("uses ids of its own, not the enquiry form's", () => {
    mount();
    expect(document.getElementById("email")).toBeNull();
    expect(document.getElementById("extra")).toBeNull();
  });

  it("says nothing until something is sent", () => {
    mount();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(field()).not.toHaveAttribute("aria-invalid");
    expect(field()).not.toHaveAttribute("aria-describedby");
  });

  it("states no privacy line beside the field (removed 2026-11-14)", () => {
    const { container } = mount();
    expect(container).not.toHaveTextContent(/privacy/i);
  });
});

describe("HeroLead, once sent", () => {
  it("hands the server what was typed", async () => {
    answering(OK);
    await send("james@example.com");
    const data = submitHeroLead.mock.calls[0][1] as FormData;
    expect(data.get("email")).toBe("james@example.com");
    expect(data.get(HONEYPOT_FIELD)).toBe("");
  });

  it("replaces the field with thanks, and the way to say more", async () => {
    answering(OK);
    await send("james@example.com");
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "Thank you. We will reply by email within 6 hours to arrange your site visit. Tell us more about your home.",
    );
    expect(screen.getByRole("link", { name: "Tell us more about your home" })).toHaveAttribute(
      "href",
      "/visit",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("promises 6 hours and no other time", async () => {
    answering(OK);
    await send("james@example.com");
    const said = (await screen.findByRole("status")).textContent!;
    expect(said.match(/within \d+ \w+|minutes|today|business/gi)).toEqual(["within 6 hours"]);
  });

  it("says what to fix, ties it to the field, and puts the visitor back in it", async () => {
    answering(INVALID);
    await send("james");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Check the email address.");
    expect(alert).toHaveAttribute("id", "hero-email-problem");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAttribute("aria-describedby", "hero-email-problem");
    expect(field()).toHaveFocus();
  });

  it("keeps what was typed after an error", async () => {
    answering(INVALID);
    await send("james");
    await screen.findByRole("alert");
    expect(field()).toHaveValue("james");
  });

  it("says a failed send failed, without blaming what was typed", async () => {
    answering({ status: "failed", values: { email: "james@example.com" } });
    await send("james@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That did not send. Please try again in a moment.",
    );
    expect(field()).not.toHaveAttribute("aria-invalid");
    expect(field()).toHaveAttribute("aria-describedby", "hero-email-problem");
    expect(field()).toHaveValue("james@example.com");
  });

  it("asks for a pause after too many tries", async () => {
    answering({ status: "failed", reason: "rate-limited", values: { email: "james@example.com" } });
    await send("james@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That is a lot of tries in a short time. Please wait a few minutes and try again.",
    );
  });

  it("does not send twice while the first is on its way", async () => {
    let finish: (value: unknown) => void = () => {};
    submitHeroLead.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    mount();
    await send("james@example.com");
    await send();
    await act(async () => finish(OK));
    expect(submitHeroLead).toHaveBeenCalledTimes(1);
  });
});

// Shivanshu, 2026-12-23: a mistyped address is said as the field is left.
describe("HeroLead, as the field is left", () => {
  const invalid = ui("en").formErrors.emailInvalid;
  const leave = (value: string) => {
    fireEvent.change(field(), { target: { value } });
    fireEvent.blur(field());
  };

  it("says what is wrong with a mistyped address, and lets the visitor go", () => {
    mount();
    act(() => field().focus());
    fireEvent.change(field(), { target: { value: "james@" } });
    act(() => screen.getByRole("button", { name: CTA }).focus());
    expect(screen.getByRole("alert")).toHaveTextContent(invalid);
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAttribute("aria-describedby", "hero-email-problem");
    expect(screen.getByRole("button", { name: CTA })).toHaveFocus();
  });

  it("says nothing of an empty field, and lets go of a mistake put right", () => {
    mount();
    leave("");
    expect(screen.queryByRole("alert")).toBeNull();
    leave("james@");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    leave("james@example.com");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field()).not.toHaveAttribute("aria-invalid");
  });

  it("gives way to the server's answer once it is sent", async () => {
    answering({ status: "failed", values: { email: "james@example.com" } });
    leave("james@");
    await send("james@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That did not send. Please try again in a moment.",
    );
    expect(field()).not.toHaveAttribute("aria-invalid");
  });

  it("still puts the visitor back in the field when the server refuses it", async () => {
    answering(INVALID);
    leave("james@");
    await send("james");
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the email address.");
    expect(field()).toHaveFocus();
  });
});

describe("HeroLead, as the analytics hear it", () => {
  // lib/lead-events.ts says what is sent; this pins that the field says it,
  // once, only for a send that went, and never with the address.
  const clarity = jest.fn();
  const gtag = jest.fn();

  beforeEach(() => {
    clarity.mockReset();
    gtag.mockReset();
    window.clarity = clarity;
    window.gtag = gtag;
  });

  afterEach(() => {
    delete window.clarity;
    delete window.gtag;
  });

  it("counts a sent address once, as the hero's", async () => {
    answering(OK);
    await send("nadia@example.com");
    expect(clarity.mock.calls.filter(([, name]) => name === "lead_sent")).toHaveLength(1);
    expect(clarity).toHaveBeenCalledWith("set", "lead_source", "hero_email");
    expect(gtag).toHaveBeenCalledWith("event", "generate_lead", { lead_source: "hero_email" });
    expect(JSON.stringify([clarity.mock.calls, gtag.mock.calls])).not.toContain("nadia");
  });

  it("counts nothing for an address that needs correcting, or a send that failed", async () => {
    submitHeroLead.mockResolvedValue({
      status: "invalid",
      fieldErrors: { email: "Enter an email address" },
      values: { email: "nadia" },
    });
    mount();
    await send("nadia");
    submitHeroLead.mockResolvedValue({ status: "failed", values: { email: "nadia@example.com" } });
    await send("nadia@example.com");
    expect(clarity).not.toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });
});
