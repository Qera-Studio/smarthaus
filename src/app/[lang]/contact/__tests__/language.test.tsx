// The two forms on an Arabic page (2.1.0). The server answers in the
// language the form says it came from (delivery.test.ts); what is pinned here
// is that each form says it, and that what a visitor reads is in Arabic while
// what is sent stays the value the server checks.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ContactForm } from "../ContactForm";
import { HeroLead } from "../../../../components/HomeHero/HeroLead";
import { INTERESTS, LOCALE_FIELD } from "../../../../lib/contact-fields";
import { ui } from "../../../../content/ui";
import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";

let mockPathname = "/ar/contact";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

const submitEnquiry = jest.fn();
const submitHeroLead = jest.fn();
jest.mock("../actions", () => ({
  submitEnquiry: (...args: unknown[]) => submitEnquiry(...args),
  submitShortEnquiry: jest.fn(),
  submitHeroLead: (...args: unknown[]) => submitHeroLead(...args),
}));

const FORM = {
  copy: CONTACT_PAGE.form,
  consent: CONSENT_COPY.form,
  whatsapp: SITE_SETTINGS.contact.whatsapp,
};
const t = ui("ar");

const sentLanguage = () =>
  document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${LOCALE_FIELD}"]`)?.value;

async function submitWith(state: unknown) {
  submitEnquiry.mockResolvedValue(state);
  render(<ContactForm {...FORM} />);
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
}

beforeEach(() => {
  mockPathname = "/ar/contact";
  submitEnquiry.mockReset();
  submitHeroLead.mockReset();
});

describe("the enquiry form's language", () => {
  it.each([
    ["/ar/contact", "ar"],
    ["/contact", "en"],
    ["/en/contact", "en"],
  ])("on %s, says %s", (path, locale) => {
    mockPathname = path;
    render(<ContactForm {...FORM} />);
    expect(sentLanguage()).toBe(locale);
  });

  it("posts the language with the form", async () => {
    await submitWith({ status: "idle" });
    const data = submitEnquiry.mock.calls[0]![1] as FormData;
    expect(data.get(LOCALE_FIELD)).toBe("ar");
  });

  it("names each interest in Arabic and sends its English value, which the server checks", () => {
    render(<ContactForm {...FORM} />);
    for (const interest of INTERESTS) {
      expect(screen.getByRole("option", { name: t.interests[interest] })).toHaveAttribute(
        "value",
        interest,
      );
    }
  });

  it("introduces its error summary in Arabic", async () => {
    await submitWith({
      status: "invalid",
      fieldErrors: { name: t.formErrors.nameMissing, phone: t.formErrors.phoneMissing },
      values: {},
    });
    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent(t.form.checkMany);
    expect(within(summary).getAllByRole("link")).toHaveLength(2);
  });

  it("thanks the visitor in Arabic, by name, kept apart from the sentence", async () => {
    await submitWith({ status: "ok", name: "James Carter", phone: "+971501234567" });
    expect(document.body.textContent).toContain("⁨James Carter⁩");
    expect(document.body.textContent).toContain("⁨+971501234567⁩");
  });

  it("types the address and the number left to right, whatever the page's direction", () => {
    const { container } = render(<ContactForm {...FORM} />);
    expect(container.querySelector('input[type="email"]')).toHaveAttribute("dir", "ltr");
    expect(container.querySelector('input[type="tel"]')).toHaveAttribute("dir", "ltr");
  });

  it("says a refused send in Arabic", async () => {
    await submitWith({ status: "failed", reason: "rate-limited", values: {} });
    expect(document.body.textContent).toContain(t.form.rateLimited);
  });
});

describe("the hero's email field's language", () => {
  it.each([
    ["/ar", "ar"],
    ["/", "en"],
    ["/en", "en"],
  ])("on %s, says %s", (path, locale) => {
    mockPathname = path;
    render(<HeroLead cta="Book a site visit" />);
    expect(sentLanguage()).toBe(locale);
  });

  it("is named and filled in Arabic", () => {
    mockPathname = "/ar";
    render(<HeroLead cta="احجز زيارة للموقع" />);
    expect(screen.getByRole("textbox", { name: t.heroLead.label })).toHaveAttribute(
      "placeholder",
      t.heroLead.placeholder,
    );
  });

  it("types the address left to right", () => {
    mockPathname = "/ar";
    render(<HeroLead cta="احجز زيارة للموقع" />);
    expect(screen.getByRole("textbox")).toHaveAttribute("dir", "ltr");
  });

  it("posts the language with the address", async () => {
    mockPathname = "/ar";
    submitHeroLead.mockResolvedValue({ status: "idle" });
    render(<HeroLead cta="احجز زيارة للموقع" />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "amal@example.com" } });
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
    });
    expect((submitHeroLead.mock.calls[0]![1] as FormData).get(LOCALE_FIELD)).toBe("ar");
  });
});
