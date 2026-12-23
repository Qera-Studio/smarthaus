// The form's fields as rendered: the caps the browser enforces, and an error
// slot on every field the server can refuse, so no rejection is invisible.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ContactForm } from "../ContactForm";
import styles from "../page.module.scss";
import { contactSchema, HONEYPOT_FIELD, MAX_LENGTH } from "../../../../lib/contact-schema";
import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";
import { ui } from "../../../../content/ui";

/** The form's labels, consent wording and number, as the pages pass them. */
const FORM = {
  copy: CONTACT_PAGE.form,
  consent: CONSENT_COPY.form,
  whatsapp: SITE_SETTINGS.contact.whatsapp,
};

/** The fields a visitor meets, in the order they are read. */
const ORDER = ["name", "email", "phone", "interest", "message"];

let mockPathname = "/contact";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));
afterEach(() => {
  mockPathname = "/contact";
});

const submitEnquiry = jest.fn();
jest.mock("../actions", () => ({
  submitEnquiry: (...args: unknown[]) => submitEnquiry(...args),
}));

/** Submits the form, and the server refuses the fields named, sending these values back. */
async function refuse(fieldErrors: Record<string, string>, values: Record<string, string> = {}) {
  submitEnquiry.mockResolvedValue({ status: "invalid", fieldErrors, values });
  render(<ContactForm {...FORM} />);
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
}

describe("field caps", () => {
  it.each([
    ["Name", MAX_LENGTH.name],
    ["Email (optional)", MAX_LENGTH.email],
    ["Phone (UAE mobile)", MAX_LENGTH.phone],
    ["Message (optional)", MAX_LENGTH.message],
  ])("caps %s at %i characters in the browser", (label, max) => {
    render(<ContactForm {...FORM} />);
    expect(screen.getByLabelText(label)).toHaveAttribute("maxLength", String(max));
  });
});

describe("session recording", () => {
  it("tells Clarity to mask the whole form, a second layer over its own setting", () => {
    render(<ContactForm {...FORM} />);
    expect(document.querySelector("form")).toHaveAttribute("data-clarity-mask", "true");
  });
});

describe("errors on the optional fields", () => {
  it("shows a message error beside the message field, tied to it", async () => {
    await refuse({ message: "Keep the message to 2,000 characters or fewer." });
    const field = screen.getByLabelText("Message (optional)");
    expect(field).toHaveAttribute("aria-invalid", "true");
    // The error alone: there is no standing limit hint to read before it.
    expect(field).toHaveAccessibleDescription("Keep the message to 2,000 characters or fewer.");
  });

  it("moves focus to the message field when it is the only error", async () => {
    await refuse({ message: "Too long." });
    expect(screen.getByLabelText("Message (optional)")).toHaveFocus();
  });

  // From each field on, everything after it refused too: the one the visitor
  // meets first takes the focus, and the summary lists them in the same order.
  it.each([0, 1, 2, 3, 4])("focuses the first of the fields refused, from field %i", async (at) => {
    const refused = ORDER.slice(at);
    // Backwards, so the order is the form's and not the server's.
    await refuse(Object.fromEntries([...refused].reverse().map((name) => [name, "Look again."])));
    expect(document.activeElement).toHaveAttribute("name", refused[0]);
    expect(
      [...screen.getByRole("alert").querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ).toEqual(refused.map((name) => `#${name}`));
  });

  it("marks neither optional field invalid when they have no error", async () => {
    await refuse({ name: "Add your name." });
    expect(screen.getByLabelText("Message (optional)")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Email (optional)")).not.toHaveAttribute("aria-invalid");
  });
});

// Shivanshu, 2026-12-21: no community, the interest in its place beside the
// phone, and the message in a row of its own.
describe("the fields and their order", () => {
  it.each(["/contact", "/ar/contact"])("are five, in the order they are read, at %s", (path) => {
    mockPathname = path;
    render(<ContactForm {...FORM} />);
    const fields = [
      ...document.querySelectorAll<HTMLInputElement>("input:not([type=hidden]), select, textarea"),
    ].filter((field) => field.name !== HONEYPOT_FIELD);
    expect(fields.map((field) => field.name)).toEqual(ORDER);
    // Tab follows the HTML, with nothing set to jump the queue.
    for (const field of fields) expect(field).not.toHaveAttribute("tabindex");
    expect(document.querySelector('[autocomplete^="address"]')).toBeNull();
  });

  it("give the message, and only the message, the whole row", () => {
    render(<ContactForm {...FORM} />);
    const wide = [...document.querySelectorAll(`.${styles.wide}`)];
    expect(wide.map((field) => field.querySelector("label")!.htmlFor)).toEqual(["message"]);
    expect(
      readFileSync(join(process.cwd(), "src/app/[lang]/contact/page.module.scss"), "utf8"),
    ).toMatch(/\.wide \{\s*grid-column: 1 \/ -1;\s*\}/);
  });

  it("have no words in Sanity for a field the form does not have", () => {
    const { submit, sending, failedMessage, sentMessage, ...fields } = CONTACT_PAGE.form;
    expect([submit, sending, failedMessage, sentMessage].every(Boolean)).toBe(true);
    expect(Object.keys(fields).sort()).toEqual([...ORDER].sort());
  });
});

// Shivanshu, 2026-12-20: nothing said which of the fields can be left empty.
describe("the fields that can be left empty", () => {
  it("say so, and no other does", () => {
    render(<ContactForm {...FORM} />);
    const said = Array.from(document.querySelectorAll("label"))
      .filter((label) => label.textContent!.includes("(optional)"))
      .map((label) => label.htmlFor);
    expect(said).toEqual(["email", "message"]);
  });

  it("say it in Arabic on an Arabic page", () => {
    mockPathname = "/ar/contact";
    render(<ContactForm {...FORM} />);
    expect(document.querySelector('label[for="message"]')).toHaveTextContent(/\(اختياري\)$/);
  });

  it("are the ones the server lets through empty, and the rest are the ones it asks for", () => {
    render(<ContactForm {...FORM} />);
    const empty = Object.fromEntries(ORDER.map((name) => [name, ""]));
    const refused = contactSchema
      .safeParse(empty)
      .error!.issues.map((issue) => String(issue.path[0]));
    // Every field a visitor sees: the honeypot's label is off the page.
    const labels = [...document.querySelectorAll("label")].filter((l) => l.htmlFor in empty);
    expect(labels).toHaveLength(5);
    for (const label of labels) {
      expect([label.htmlFor, label.textContent!.includes("(optional)")]).toEqual([
        label.htmlFor,
        !refused.includes(label.htmlFor),
      ]);
    }
  });
});

describe("the message", () => {
  // A line at the foot of the form asked for a sentence and got one line high.
  it("is a box of three lines, taking line breaks", () => {
    render(<ContactForm {...FORM} />);
    const message = screen.getByLabelText("Message (optional)");
    expect(message.tagName).toBe("TEXTAREA");
    expect(message).toHaveAttribute("rows", "3");
  });

  it("comes back with its lines after a failed attempt", async () => {
    await refuse({ name: "Add your name." }, { message: "Line one\nLine two" });
    expect(screen.getByLabelText("Message (optional)")).toHaveValue("Line one\nLine two");
  });
});

// No tick box on any form since 2026-12-20 (Shivanshu). Compliance's condition
// for taking them out: the line saying what the details are for stands
// before the button, on every form that asks for a name and a number.
describe("what the details are for", () => {
  it("is said before the button, with no box to tick", () => {
    render(<ContactForm {...FORM} />);
    expect(screen.queryAllByRole("checkbox")).toEqual([]);
    const { helperLead, helperLinkText } = CONSENT_COPY.form.required;
    const link = screen.getByRole("link", { name: helperLinkText });
    expect(link).toHaveAttribute("href", "/privacy");
    expect(link.parentElement).toHaveTextContent(`${helperLead} ${helperLinkText}.`);
    expect(link.compareDocumentPosition(screen.getByRole("button"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});

describe("the interest, with none chosen for the visitor", () => {
  // A default logged every lead that skipped the field as that default
  // (checklist 86, critique 10).
  const interest = () => screen.getByLabelText("What are you looking for?");

  it("is labelled as the contact page in Sanity words it", () => {
    expect(CONTACT_PAGE.form.interest.label).toBe("What are you looking for?");
  });

  it("starts on a blank first option that cannot be picked back", () => {
    render(<ContactForm {...FORM} />);
    expect(interest()).toHaveValue("");
    const first = screen.getByRole("option", { name: "Choose one" });
    expect(first).toHaveValue("");
    expect(first).toBeDisabled();
    expect((first as HTMLOptionElement).selected).toBe(true);
  });

  it("keeps the visitor's choice after a failed attempt", async () => {
    await refuse({ name: "Add your name." }, { interest: "Both" });
    expect(interest()).toHaveValue("Both");
  });
});

describe("errors on the email and the interest", () => {
  // An interest outside the list only comes from a request our form did not
  // make; the server still refuses it, and the select still says so.
  it.each([
    ["email", "Email (optional)", "Check the email address."],
    ["interest", CONTACT_PAGE.form.interest.label, "Choose one of the options."],
  ])("shows a %s error beside its field, tied to it", async (field, label, message) => {
    await refuse({ [field]: message });
    const control = screen.getByLabelText(label);
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription(message);
  });
});

// Shivanshu, 2026-12-23: a mistyped email or number is said as its field is
// left, not only once the form is sent.
describe("a mistyped email or number, as its field is left", () => {
  const e = ui("en").formErrors;
  const EMAIL = "Email (optional)";
  const PHONE = "Phone (UAE mobile)";
  const leave = (label: string, value: string) => {
    const control = screen.getByLabelText(label);
    fireEvent.change(control, { target: { value } });
    fireEvent.blur(control);
    return control;
  };

  it.each([
    [EMAIL, "amal@", e.emailInvalid],
    [PHONE, "0412", e.phoneInvalid],
  ])("is said beside %s at once, and as it appears, with no summary", (label, value, message) => {
    render(<ContactForm {...FORM} />);
    const control = leave(label, value);
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription(message);
    expect(screen.getAllByRole("alert").map((el) => el.textContent)).toEqual([message]);
    expect(control).not.toHaveFocus();
  });

  it("keeps each to its own field, says nothing of an empty one, and lets go of one put right", () => {
    render(<ContactForm {...FORM} />);
    leave(EMAIL, "");
    leave(PHONE, "");
    expect(screen.queryAllByRole("alert")).toEqual([]);
    const email = leave(EMAIL, "amal@");
    const phone = leave(PHONE, "0412");
    expect(email).toHaveAccessibleDescription(e.emailInvalid);
    expect(phone).toHaveAccessibleDescription(e.phoneInvalid);
    leave(EMAIL, "amal@example.com");
    expect(email).not.toHaveAttribute("aria-invalid");
    expect(phone).toHaveAttribute("aria-invalid", "true");
  });

  it("gives way to the server's answer once the form is sent", async () => {
    await refuse({ name: "Please tell us your name." });
    leave(EMAIL, "amal@");
    expect(screen.getByLabelText(EMAIL)).toHaveAttribute("aria-invalid", "true");
    // A new answer, as the server gives each time.
    submitEnquiry.mockResolvedValue({
      status: "invalid",
      fieldErrors: { name: "Please tell us your name." },
      values: {},
    });
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
    });
    expect(screen.getByLabelText(EMAIL)).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("a second press while the enquiry is sending", () => {
  it("sends nothing more: the enquiry goes once", async () => {
    submitEnquiry.mockReset();
    let finish!: (state: unknown) => void;
    submitEnquiry.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<ContactForm {...FORM} />);
    const form = document.querySelector("form")!;
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(screen.getByRole("button", { name: CONTACT_PAGE.form.sending })).toBeInTheDocument();
    await act(async () => {
      fireEvent.submit(form);
    });
    await act(async () => {
      finish({ status: "invalid", fieldErrors: { name: "Add your name." }, values: {} });
    });
    expect(submitEnquiry).toHaveBeenCalledTimes(1);
  });
});

describe("instructions without standing hint lines (WCAG 3.3.2)", () => {
  // 2026-10-06, at Shivanshu's call: no hint line sits under a field until
  // its value is wrong. The phone format moved into the label, where 3.3.2
  // still has it before anything is typed.
  it("states the phone format in the label, before anything is typed", () => {
    render(<ContactForm {...FORM} />);
    expect(screen.getByRole("textbox", { name: "Phone (UAE mobile)" })).toBeInTheDocument();
  });

  it("describes no field before the visitor has submitted anything", () => {
    render(<ContactForm {...FORM} />);
    const fields = document.querySelectorAll("input:not([type=hidden]), select, textarea");
    expect(fields.length).toBeGreaterThanOrEqual(5);
    for (const field of fields) {
      expect(field).not.toHaveAttribute("aria-describedby");
    }
    expect(document.getElementById("phone-hint")).toBeNull();
    expect(document.getElementById("message-hint")).toBeNull();
  });

  // The label says which numbers: "Phone (UAE mobile)" (Shivanshu, 2026-12-20).
  it("says a number is wrong in a few words, under a label that says which are right", async () => {
    await refuse({ phone: "Please enter a valid UAE mobile number." });
    const phone = screen.getByLabelText("Phone (UAE mobile)");
    expect(phone).toHaveAttribute("aria-invalid", "true");
    expect(phone).toHaveAccessibleDescription("Please enter a valid UAE mobile number.");
  });

  it("still stops the message at its limit in the browser, so the limit needs no notice", () => {
    render(<ContactForm {...FORM} />);
    expect(screen.getByLabelText("Message (optional)")).toHaveAttribute("maxLength", "2000");
  });
});

describe("the error summary (Accessibility System §12)", () => {
  it("lists every problem once, in the order the fields appear", async () => {
    await refuse({ message: "Too long.", phone: "Add a phone.", name: "Add your name." });
    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("Check these before sending:");
    expect(Array.from(summary.querySelectorAll("li")).map((item) => item.textContent)).toEqual([
      "Add your name.",
      "Add a phone.",
      "Too long.",
    ]);
  });

  it("says 'this' for a single problem", async () => {
    await refuse({ name: "Add your name." });
    expect(screen.getByRole("alert")).toHaveTextContent("Check this before sending:");
  });

  it("links each problem to its field", async () => {
    await refuse({ phone: "Add a phone.", interest: "Choose one." });
    const links = screen.getAllByRole("link", { name: /Add a phone|Choose one/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#phone", "#interest"]);
    for (const link of links) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
    }
  });

  it("is the only alert: the field messages are read with their fields instead", async () => {
    await refuse({ name: "Add your name.", phone: "Add a phone." });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Add your name.");
  });

  it("still moves focus to the first field in error", async () => {
    await refuse({ phone: "Add a phone.", name: "Add your name." });
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });

  it("is absent before a submit and after a failed send, which has its own banner", async () => {
    submitEnquiry.mockResolvedValue({ status: "failed", values: {} });
    render(<ContactForm {...FORM} />);
    expect(screen.queryByText(/before sending/)).toBeNull();
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("That didn’t send.");
    expect(screen.queryByText(/before sending/)).toBeNull();
  });

  it("ignores an empty error map rather than rendering an empty box", async () => {
    await refuse({});
    expect(screen.queryByText(/before sending/)).toBeNull();
  });
});
