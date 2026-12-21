// The form as the server draws it after a post without JavaScript: the answer
// is in React's form state, so every step reads it on its first render.
import { render, screen } from "@testing-library/react";

import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";
import { VISIT_PAGE } from "../../../../../sanity/seed/visit-page";
import { ui } from "../../../../content/ui";
import type { ContactState } from "../../contact/state";
import { VisitForm } from "../VisitForm";

let mockPosted: ContactState;
jest.mock("../../contact/state", () => ({
  get INITIAL_STATE() {
    return mockPosted;
  },
}));
jest.mock("../../contact/actions", () => ({ submitVisit: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => "/visit" }));

const v = ui("en").visit;
const FULL = {
  name: "Amal Haddad",
  phone: "0501234567",
  email: "amal@example.com",
  organisation: "Haddad Interiors",
  emirate: "Sharjah",
  community: "Al Majaz",
  unit: "Villa 24",
  street: "Corniche Street",
  propertyType: "Villa",
  stage: "Renovation",
  automation: "Wired",
  date: "2026-12-14",
  time: "Evening",
};

const after = (posted: ContactState) => {
  mockPosted = posted;
  return render(
    <VisitForm
      copy={VISIT_PAGE}
      contact={CONTACT_PAGE.form}
      privacy={CONSENT_COPY.form.required}
      whatsapp={SITE_SETTINGS.contact.whatsapp}
    />,
  );
};
const value = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!.value;
const picked = (name: string) =>
  document.querySelector<HTMLInputElement>(`[name="${name}"]:checked`)?.value;
const shown = () => screen.getByRole("heading", { level: 2 }).textContent;

describe("a form that was refused", () => {
  it("opens on the step that holds the first slip, with its words beside it", () => {
    after({ status: "invalid", fieldErrors: { community: "Which area?" }, values: FULL });
    expect(shown()).toBe(VISIT_PAGE.steps.address.heading);
    expect(document.getElementById("community")).toHaveAccessibleDescription("Which area?");
  });

  it("holds everything that was typed and picked", () => {
    after({ status: "invalid", fieldErrors: { name: "Your name?" }, values: FULL });
    expect(shown()).toBe(VISIT_PAGE.steps.about.heading);
    for (const id of ["name", "phone", "email", "organisation", "community", "unit", "street"])
      expect([id, value(id)]).toEqual([id, FULL[id as keyof typeof FULL]]);
    for (const name of ["emirate", "propertyType", "automation", "time"])
      expect([name, picked(name)]).toEqual([name, FULL[name as keyof typeof FULL]]);
    expect(screen.getByText(v.outsideDubai)).toBeInTheDocument();
  });

  // A refusal the form has no field for is still an answer: the first step.
  it("starts at the beginning when the slip is in no step of its own", () => {
    after({ status: "invalid", fieldErrors: { message: "Too long" }, values: {} });
    expect(shown()).toBe(VISIT_PAGE.steps.about.heading);
    // And what was left out goes back to the answers the form starts with.
    expect([picked("emirate"), picked("automation")]).toEqual(["Dubai", "Not sure yet"]);
  });
});

it("a send that failed opens on the last step, with the way round it and every answer", () => {
  after({ status: "failed", values: FULL });
  expect(shown()).toBe(VISIT_PAGE.steps.visit.heading);
  expect(screen.getByRole("alert")).toHaveTextContent(ui("en").form.failed);
  expect(screen.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
    "href",
    expect.stringContaining(`wa.me/${SITE_SETTINGS.contact.whatsapp}`),
  );
  expect(value("name")).toBe(FULL.name);
  expect([picked("day"), document.querySelector('[name="date"]')]).toEqual([
    FULL.date,
    expect.objectContaining({ value: FULL.date }),
  ]);
});

it("a visit asked for says so in place of the form", () => {
  after({
    status: "ok",
    name: "  Amal Haddad",
    phone: "+971501234567",
    date: "2026-12-14",
    time: "Evening",
  });
  expect(document.querySelector("form")).toBeNull();
  expect(shown()).toBe(v.doneTitle("Amal"));
});
