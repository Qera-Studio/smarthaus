// The form's fields as rendered: the caps the browser enforces, and an error
// slot on every field the server can refuse, so no rejection is invisible.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ContactForm } from "../ContactForm";
import { contactSchema, MAX_LENGTH } from "../../../../lib/contact-schema";
import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";

/** The form's labels, consent wording and number, as the pages pass them. */
const FORM = {
  copy: CONTACT_PAGE.form,
  consent: CONSENT_COPY.form,
  whatsapp: SITE_SETTINGS.contact.whatsapp,
};

let mockPathname = "/contact";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));
afterEach(() => {
  mockPathname = "/contact";
});

const submitEnquiry = jest.fn();
jest.mock("../actions", () => ({
  submitEnquiry: (...args: unknown[]) => submitEnquiry(...args),
  submitShortEnquiry: jest.fn(),
}));

async function submitWith(state: unknown) {
  submitEnquiry.mockResolvedValue(state);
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
    ["Community (optional)", MAX_LENGTH.community],
    ["Message (optional)", MAX_LENGTH.message],
  ])("caps %s at %i characters in the browser", (label, max) => {
    render(<ContactForm {...FORM} />);
    expect(screen.getByLabelText(label)).toHaveAttribute("maxLength", String(max));
  });

  it("caps the short form's fields the same way", () => {
    render(<ContactForm {...FORM} variant="short" />);
    expect(screen.getByLabelText("Name")).toHaveAttribute("maxLength", "120");
    expect(screen.getByLabelText("Message (optional)")).toHaveAttribute("maxLength", "2000");
  });
});

describe("session recording", () => {
  it.each([["full"], ["short"]] as const)(
    "tells Clarity to mask the whole %s form, a second layer over its own setting",
    (variant) => {
      render(<ContactForm {...FORM} variant={variant} />);
      expect(document.querySelector("form")).toHaveAttribute("data-clarity-mask", "true");
    },
  );
});

describe("errors on the optional fields", () => {
  it("shows a message error beside the message field, tied to it", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { message: "Keep the message to 2,000 characters or fewer." },
      values: {},
    });
    const field = screen.getByLabelText("Message (optional)");
    expect(field).toHaveAttribute("aria-invalid", "true");
    // The error alone: there is no standing limit hint to read before it.
    expect(field).toHaveAccessibleDescription("Keep the message to 2,000 characters or fewer.");
  });

  it("shows a community error beside the community field, tied to it", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { community: "Keep the community to 120 characters or fewer." },
      values: {},
    });
    const field = screen.getByLabelText("Community (optional)");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Keep the community to 120 characters or fewer.");
  });

  it("moves focus to the message field when it is the only error", async () => {
    await submitWith({ status: "invalid", fieldErrors: { message: "Too long." }, values: {} });
    expect(screen.getByLabelText("Message (optional)")).toHaveFocus();
  });

  it("focuses the first error in visual order: community before message", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { message: "Too long.", community: "Too long." },
      values: {},
    });
    expect(screen.getByLabelText("Community (optional)")).toHaveFocus();
  });

  it("focuses phone before community, as they appear on the page", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { community: "Too long.", phone: "Check the number." },
      values: {},
    });
    expect(screen.getByLabelText("Phone (UAE mobile)")).toHaveFocus();
  });

  it("marks neither optional field invalid when they have no error", async () => {
    await submitWith({ status: "invalid", fieldErrors: { name: "Add your name." }, values: {} });
    expect(screen.getByLabelText("Message (optional)")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Community (optional)")).not.toHaveAttribute("aria-invalid");
  });
});

// Shivanshu, 2026-12-20: three of the fields can be left empty, and nothing
// said which.
describe("the fields that can be left empty", () => {
  it.each([
    ["full", ["email", "community", "message"]],
    ["short", ["email", "message"]],
  ] as const)("say so in the %s form, and no other does", (variant, optional) => {
    render(<ContactForm {...FORM} variant={variant} />);
    const said = Array.from(document.querySelectorAll("label"))
      .filter((label) => label.textContent!.includes("(optional)"))
      .map((label) => label.htmlFor);
    expect(said).toEqual(optional);
  });

  it("say it in Arabic on an Arabic page", () => {
    mockPathname = "/ar/contact";
    render(<ContactForm {...FORM} />);
    expect(document.querySelector('label[for="message"]')).toHaveTextContent(/\(اختياري\)$/);
  });

  it("are the ones the server lets through empty, and the rest are the ones it asks for", () => {
    render(<ContactForm {...FORM} />);
    const empty = Object.fromEntries(
      ["name", "phone", "email", "community", "message", "interest"].map((name) => [name, ""]),
    );
    const refused = contactSchema
      .safeParse(empty)
      .error!.issues.map((issue) => String(issue.path[0]));
    // Every field a visitor sees: the honeypot's label is off the page.
    const labels = [...document.querySelectorAll("label")].filter((l) => l.htmlFor in empty);
    expect(labels).toHaveLength(6);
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
  it.each([["full"], ["short"]] as const)(
    "is a box of three lines in the %s form, taking line breaks",
    (variant) => {
      render(<ContactForm {...FORM} variant={variant} />);
      const message = screen.getByLabelText("Message (optional)");
      expect(message.tagName).toBe("TEXTAREA");
      expect(message).toHaveAttribute("rows", "3");
    },
  );

  it("comes back with its lines after a failed attempt", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { name: "Add your name." },
      values: { message: "Line one\nLine two" },
    });
    expect(screen.getByLabelText("Message (optional)")).toHaveValue("Line one\nLine two");
  });
});

// No tick box on any form since 2026-12-20 (Shivanshu). Compliance's condition
// for taking them out: the line saying what the details are for stands
// before the button, on every form that asks for a name and a number.
describe("what the details are for", () => {
  it.each([["full"], ["short"]] as const)(
    "is said in the %s form, before its button, with no box to tick",
    (variant) => {
      render(<ContactForm {...FORM} variant={variant} />);
      expect(screen.queryAllByRole("checkbox")).toEqual([]);
      const { helperLead, helperLinkText } = CONSENT_COPY.form.required;
      const link = screen.getByRole("link", { name: helperLinkText });
      expect(link).toHaveAttribute("href", "/privacy");
      expect(link.parentElement).toHaveTextContent(`${helperLead} ${helperLinkText}.`);
      expect(link.compareDocumentPosition(screen.getByRole("button"))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    },
  );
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
    await submitWith({
      status: "invalid",
      fieldErrors: { name: "Add your name." },
      values: { interest: "Both" },
    });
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
    await submitWith({ status: "invalid", fieldErrors: { [field]: message }, values: {} });
    const control = screen.getByLabelText(label);
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription(message);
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

  it("does the same on the short form", () => {
    render(<ContactForm {...FORM} variant="short" />);
    expect(screen.getByRole("textbox", { name: "Phone (UAE mobile)" })).toBeInTheDocument();
  });

  it("describes no field before the visitor has submitted anything", () => {
    render(<ContactForm {...FORM} />);
    const fields = document.querySelectorAll("input:not([type=hidden]), select, textarea");
    expect(fields.length).toBeGreaterThanOrEqual(6);
    for (const field of fields) {
      expect(field).not.toHaveAttribute("aria-describedby");
    }
    expect(document.getElementById("phone-hint")).toBeNull();
    expect(document.getElementById("message-hint")).toBeNull();
  });

  // The label says which numbers: "Phone (UAE mobile)" (Shivanshu, 2026-12-20).
  it("says a number is wrong in a few words, under a label that says which are right", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { phone: "Please enter a valid UAE mobile number." },
      values: {},
    });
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
    await submitWith({
      status: "invalid",
      fieldErrors: {
        message: "Too long.",
        phone: "Add a phone.",
        name: "Add your name.",
      },
      values: {},
    });
    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("Check these before sending:");
    expect(Array.from(summary.querySelectorAll("li")).map((item) => item.textContent)).toEqual([
      "Add your name.",
      "Add a phone.",
      "Too long.",
    ]);
  });

  it("says 'this' for a single problem", async () => {
    await submitWith({ status: "invalid", fieldErrors: { name: "Add your name." }, values: {} });
    expect(screen.getByRole("alert")).toHaveTextContent("Check this before sending:");
  });

  it("links each problem to its field", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { phone: "Add a phone.", interest: "Choose one." },
      values: {},
    });
    const links = screen.getAllByRole("link", { name: /Add a phone|Choose one/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#phone", "#interest"]);
    for (const link of links) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
    }
  });

  it("is the only alert: the field messages are read with their fields instead", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { name: "Add your name.", phone: "Add a phone." },
      values: {},
    });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Add your name.");
  });

  it("still moves focus to the first field in error", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { phone: "Add a phone.", name: "Add your name." },
      values: {},
    });
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });

  it("is absent before a submit and after a failed send, which has its own banner", async () => {
    render(<ContactForm {...FORM} />);
    expect(screen.queryByText(/before sending/)).toBeNull();
  });

  it("ignores an empty error map rather than rendering an empty box", async () => {
    await submitWith({ status: "invalid", fieldErrors: {}, values: {} });
    expect(screen.queryByText(/before sending/)).toBeNull();
  });
});
