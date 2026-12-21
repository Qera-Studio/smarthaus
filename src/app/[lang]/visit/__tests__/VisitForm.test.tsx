// The site-visit form as a visitor works through it (checklist 40): what each
// step asks for, what it refuses and how it says so, what the list beside it
// shows, and that nothing typed is ever lost. How it looks is e2e's.
import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { CONSENT_COPY } from "../../../../../sanity/seed/consent-copy";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import { SITE_SETTINGS } from "../../../../../sanity/seed/site-settings";
import { VISIT_PAGE } from "../../../../../sanity/seed/visit-page";
import { AREAS } from "../../../../content/visit";
import { ui } from "../../../../content/ui";
import { HONEYPOT_FIELD, LOCALE_FIELD } from "../../../../lib/contact-fields";
import { EMIRATES, VISIT_START } from "../../../../lib/visit-fields";
import type { ContactState } from "../../contact/state";
import { VisitForm } from "../VisitForm";

let mockPathname = "/visit";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

const submitVisit = jest.fn();
jest.mock("../../contact/actions", () => ({
  submitVisit: (...args: unknown[]) => submitVisit(...args),
}));

const trackLead = jest.fn();
const trackVisitStep = jest.fn();
jest.mock("../../../../lib/lead-events", () => ({
  trackLead: (...args: unknown[]) => trackLead(...args),
  trackVisitStep: (...args: unknown[]) => trackVisitStep(...args),
}));

// A Wednesday, noon in Dubai. Only the date is held: the timers run.
const NOW = new Date("2026-12-09T08:00:00Z");
const TIMERS = [
  "nextTick",
  "queueMicrotask",
  "setImmediate",
  "clearImmediate",
  "setTimeout",
  "clearTimeout",
  "setInterval",
  "clearInterval",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "performance",
] as const;
beforeAll(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: [...TIMERS] });
});
afterAll(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  mockPathname = "/visit";
  submitVisit.mockReset();
  trackLead.mockReset();
  trackVisitStep.mockReset();
});

const t = ui("en");
const v = t.visit;

const mount = () =>
  render(
    <VisitForm
      copy={VISIT_PAGE}
      contact={CONTACT_PAGE.form}
      privacy={CONSENT_COPY.form.required}
      whatsapp={SITE_SETTINGS.contact.whatsapp}
    />,
  );

const input = (name: string) => document.querySelector<HTMLInputElement>(`#${name}`)!;
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const radio = (name: string, value: string) =>
  document.querySelector<HTMLInputElement>(`[name="${name}"][value="${value}"]`)!;
const pick = (name: string, value: string) => fireEvent.click(radio(name, value));
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const heading = () => screen.getByRole("heading", { level: 2 });
const alerts = () => screen.queryAllByRole("alert").map((el) => el.textContent);
/** The answers so far, as one list; jsdom shows both of its copies. */
const list = () =>
  within(screen.getByRole("region", { name: v.soFar }))
    .getAllByRole("list")
    .at(-1)!;
const rows = () =>
  Array.from(list().querySelectorAll("dl > div")).map((row) =>
    Array.from(row.children).map((cell) => cell.textContent),
  );
const edit = (step: string) =>
  act(async () => {
    fireEvent.click(within(list()).getByRole("button", { name: `Edit ${step}` }));
  });

async function toAddress() {
  mount();
  type("name", "Amal Haddad");
  type("phone", "0501234567");
  await press("Next");
}
async function toProperty() {
  await toAddress();
  type("community", "Palm Jumeirah");
  type("unit", "Villa 24");
  type("street", "Golf Place");
  await press("Next");
}
async function toVisit() {
  await toProperty();
  await press("Next");
}
async function toSend() {
  await toVisit();
  pick("day", "2026-12-10");
  pick("time", "Morning");
}
const OK: ContactState = {
  status: "ok",
  name: "Amal Haddad",
  phone: "+971501234567",
  date: "2026-12-10",
  time: "Morning",
};

describe("the first step", () => {
  it("is the one that shows, with the answers most visitors would give already given", () => {
    mount();
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(screen.getByText("Step 1 of 4")).toBeVisible();
    for (const name of ["emirate", "automation", "time"] as const)
      expect(radio(name, VISIT_START[name])).toBeChecked();
    expect(document.querySelectorAll('[name="propertyType"]:checked')).toHaveLength(0);
  });

  it("takes nothing from whoever is reading: no focus, and no step told to the analytics", () => {
    mount();
    expect(document.body).toHaveFocus();
    expect(trackVisitStep).not.toHaveBeenCalled();
  });

  it("says which fields can be left empty", () => {
    mount();
    expect(screen.getByLabelText("Company (optional)")).toBe(input("organisation"));
    expect(screen.getByLabelText("Name")).toBe(input("name"));
  });

  it("says before the phone and the email that one of them is enough", () => {
    mount();
    // Neither is optional by itself, so neither says it is.
    expect(screen.getByLabelText("Phone (UAE mobile)")).toBe(input("phone"));
    expect(screen.getByLabelText("Email")).toBe(input("email"));
    for (const name of ["phone", "email"])
      expect(input(name)).toHaveAccessibleDescription(v.reachHint);
    expect(screen.getByText(v.reachHint)).toHaveProperty(
      "nextElementSibling",
      input("phone").closest("div[class]")!.parentElement,
    );
  });

  it("goes on with an email and no number, and lists the one there is", async () => {
    mount();
    type("name", "Amal Haddad");
    type("email", "amal@example.com");
    await press("Next");
    expect(heading()).toHaveTextContent("Where is the property?");
    expect(rows().slice(0, 2)).toEqual([
      ["Name", "Amal Haddad"],
      ["Email", "amal@example.com"],
    ]);
  });

  it("drops the want of a number once an email is begun, but never a wrong number's error", async () => {
    mount();
    type("name", "Amal");
    await press("Next");
    expect(alerts()).toEqual([t.formErrors.reachMissing]);
    expect(input("phone")).toHaveFocus();
    expect(input("phone")).toHaveAccessibleDescription(
      `${t.formErrors.reachMissing} ${v.reachHint}`,
    );
    type("email", "amal@example.com");
    expect(alerts()).toEqual([]);
    type("phone", "12");
    await press("Next");
    expect(alerts()).toEqual([t.formErrors.phoneInvalid]);
    type("email", "amal@example.org");
    expect(alerts()).toEqual([t.formErrors.phoneInvalid]);
  });

  it("stays, says what is missing beside each field, and puts the cursor in the first", async () => {
    mount();
    await press("Next");
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(alerts()).toEqual([t.formErrors.visitNameMissing, t.formErrors.reachMissing]);
    expect(input("name")).toHaveFocus();
    expect(input("name")).toHaveAccessibleDescription(t.formErrors.visitNameMissing);
    expect(input("name")).toBeInvalid();
    expect(input("email")).not.toBeInvalid();
  });

  it("drops an error as its field is put right, and keeps the others", async () => {
    mount();
    await press("Next");
    type("name", "Amal");
    expect(alerts()).toEqual([t.formErrors.reachMissing]);
    expect(input("name")).not.toBeInvalid();
  });

  it("puts the cursor in the second field when only that one is wrong", async () => {
    mount();
    type("name", "Amal");
    type("phone", "04 123 4567");
    await press("Next");
    expect(alerts()).toEqual([t.formErrors.phoneInvalid]);
    expect(input("phone")).toHaveFocus();
  });

  it("groups a number as it is typed", () => {
    mount();
    type("phone", "0501234567");
    expect(input("phone")).toHaveValue("050 123 4567");
  });

  it("leaves a number alone while its middle is being changed, where the cursor would jump", () => {
    mount();
    type("phone", "0501234567");
    const field = input("phone");
    Object.defineProperty(field, "selectionStart", { value: 4, configurable: true });
    type("phone", "050 923 45679");
    expect(field).toHaveValue("050 923 45679");
  });
});

describe("going on and back", () => {
  it("opens the next step, puts the focus on its heading, and says which step it is", async () => {
    await toAddress();
    expect(heading()).toHaveTextContent("Where is the property?");
    expect(heading()).toHaveFocus();
    expect(heading()).toHaveAccessibleDescription("Step 2 of 4");
  });

  // React runs a render's effects a moment after it is on the page. A press in
  // that moment, on the render the form's own look at the step makes, once had
  // the old step's heading take the focus and go with it, which left it on the
  // page's body (WebKit on Linux, 2026-12-21, checklist 208).
  it.each([0, 1, 2, 3, 4, 5, 6])(
    "puts the focus there from a press %i turns after the form looked the step over",
    async (turns) => {
      await toAddress();
      const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      const turn = () => new Promise((done) => setTimeout(done));
      const later = jest.spyOn(window, "setTimeout");
      fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 1 });
      const [look] = later.mock.calls.find(([, ms]) => ms === 200)!;
      later.mockRestore();
      type("unit", "Villa 24");
      type("street", "Golf Place");
      // As a browser runs it: act() would leave no moment between the two.
      env.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        (look as () => void)();
        for (let i = 0; i < turns; i += 1) await turn();
        screen.getByRole("button", { name: "Next" }).click();
        for (let i = 0; i < 20; i += 1) await turn();
      } finally {
        env.IS_REACT_ACT_ENVIRONMENT = true;
      }
      expect(heading()).toHaveTextContent("Tell us about the property");
      expect(heading()).toHaveFocus();
    },
  );

  it("finds everything as it was on the way back", async () => {
    await toAddress();
    await press("Back");
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(heading()).toHaveFocus();
    expect(input("name")).toHaveValue("Amal Haddad");
    expect(input("phone")).toHaveValue("050 123 4567");
  });

  it("has no way back from the first step", () => {
    mount();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("tells the analytics each step once, however often it is gone back to", async () => {
    await toAddress();
    await press("Back");
    await press("Next");
    type("community", "Al Barari");
    type("unit", "7");
    type("street", "Sumac Street");
    await press("Next");
    expect(trackVisitStep.mock.calls).toEqual([[2], [3]]);
  });

  it("brings the card's head back when its foot is all that shows", async () => {
    const scrolled = jest.fn();
    Element.prototype.scrollIntoView = scrolled;
    const box = jest
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue({ top: -300 } as DOMRect);
    try {
      await toAddress();
      expect(scrolled).toHaveBeenCalledTimes(1);
    } finally {
      box.mockRestore();
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  // Safari's arrows move through a group without the page following them.
  it("keeps the choice a key came to on the screen, and leaves the rest alone", () => {
    const scrolled = jest.fn();
    Element.prototype.scrollIntoView = scrolled;
    try {
      mount();
      fireEvent.keyUp(radio("emirate", "Ajman"), { key: "ArrowRight" });
      expect(scrolled.mock.instances).toEqual([radio("emirate", "Ajman")]);
      expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
      fireEvent.keyUp(input("name"), { key: "a" });
      fireEvent.click(radio("emirate", "Sharjah"));
      expect(scrolled).toHaveBeenCalledTimes(1);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("moves on with Enter, as any form does: its one submit button is the step's", async () => {
    mount();
    expect(document.querySelectorAll("form button[type=submit]")).toHaveLength(1);
    for (const button of document.querySelectorAll("form button:not([type=submit])"))
      expect(button).toHaveAttribute("type", "button");
  });
});

describe("the address", () => {
  const suggested = () =>
    within(screen.getByRole("group", { name: v.suggested }))
      .getAllByRole("button")
      .map((button) => button.textContent);

  it("offers the emirate's areas until one is typed", async () => {
    await toAddress();
    expect(suggested()).toEqual(AREAS.en.Dubai.slice(0, 6));
    type("community", "jum");
    expect(suggested()).toEqual(["Palm Jumeirah", "Jumeirah Golf Estates", "Jumeirah Islands"]);
    type("community", "Somewhere else");
    expect(screen.queryByRole("group", { name: v.suggested })).toBeNull();
  });

  it("takes a tapped area, and puts the offers away", async () => {
    await toAddress();
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 1 });
    expect(input("community")).toHaveValue("Palm Jumeirah");
    expect(screen.queryByRole("group", { name: v.suggested })).toBeNull();
    // A finger: the field would only bring the phone's keyboard up.
    expect(input("community")).not.toHaveFocus();
  });

  it("keeps a keyboard's place: the field takes the focus the button had", async () => {
    await toAddress();
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 0 });
    expect(input("community")).toHaveFocus();
  });

  it("lets go of a Dubai area when the home turns out to be elsewhere", async () => {
    await toAddress();
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }));
    pick("emirate", "Sharjah");
    expect(input("community")).toHaveValue("");
    expect(suggested()).toEqual(AREAS.en.Sharjah);
  });

  it("but never of one the visitor typed", async () => {
    await toAddress();
    type("community", "Street 14, behind the school");
    pick("emirate", "Sharjah");
    expect(input("community")).toHaveValue("Street 14, behind the school");
  });

  // Anywhere in the UAE is the same to us (Shivanshu, 2026-12-21).
  it("says nothing under the emirates, whichever is chosen", async () => {
    await toAddress();
    const group = screen.getByRole("radiogroup", { name: "Emirate" });
    const words = group.textContent;
    for (const emirate of EMIRATES) {
      pick("emirate", emirate);
      expect([emirate, group.textContent]).toEqual([emirate, words]);
    }
    expect(words).toBe(`Emirate${EMIRATES.join("")}`);
  });

  // Shivanshu, 2026-12-20: nobody can visit a home without its address.
  it("needs the area, the number and the street, each in its own words", async () => {
    await toAddress();
    await press("Next");
    expect(alerts()).toEqual([
      t.formErrors.communityMissing,
      t.formErrors.unitMissing,
      t.formErrors.streetMissing,
    ]);
    expect(input("community")).toHaveFocus();
    type("community", "Al Barari");
    type("street", "  ");
    await press("Next");
    expect(alerts()).toEqual([t.formErrors.unitMissing, t.formErrors.streetMissing]);
    expect(input("unit")).toHaveFocus();
    // None of the three is called optional.
    for (const label of ["Community or area", "Home number", "Street or building"])
      expect(screen.getByLabelText(label)).toBeVisible();
  });
});

describe("the property", () => {
  const slider = () => screen.getByRole("slider", { name: "Property stage (optional)" });

  it("can be passed over whole", async () => {
    await toProperty();
    await press("Next");
    expect(heading()).toHaveTextContent("When should we come?");
  });

  it("takes a type back once it is given, and the focus stays in the group", async () => {
    await toProperty();
    expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
    pick("propertyType", "Villa");
    await press("Clear Property type");
    expect(radio("propertyType", "Villa")).not.toBeChecked();
    expect(radio("propertyType", "Villa")).toHaveFocus();
    expect(rows().flat()).not.toContain("Villa");
    expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
  });

  it("has no stage until one is chosen, and says so", async () => {
    await toProperty();
    expect(slider()).toHaveAttribute("aria-valuetext", v.stageUnset);
    expect(screen.getByText(v.stageHint)).toBeVisible();
    expect(rows().flat()).not.toContain("Property stage");
  });

  it("is a slider with four named stops", async () => {
    await toProperty();
    fireEvent.change(slider(), { target: { value: "2" } });
    expect(slider()).toHaveAttribute("aria-valuetext", "Ready");
    expect(rows()).toContainEqual(["Property stage", "Ready"]);
    expect(screen.getByRole("button", { name: "Ready", pressed: true })).toBeVisible();
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(3);
  });

  // A range already stands at its first stop, so pressing there changes
  // nothing, and a browser says nothing.
  it("takes a press on the first stop for an answer", async () => {
    await toProperty();
    fireEvent.click(slider());
    expect(slider()).toHaveAttribute("aria-valuetext", "Being built");
  });

  it("can be answered by its stops' names, and taken back", async () => {
    await toProperty();
    await press("Existing property");
    expect(rows()).toContainEqual(["Property stage", "Existing property"]);
    await press("Clear Property stage");
    expect(slider()).toHaveAttribute("aria-valuetext", v.stageUnset);
    expect(slider()).toHaveFocus();
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
  });

  // Shivanshu, 2026-12-20: a line about the stage chosen, and one of general
  // advice, served no purpose. The one line left never changes.
  it("says nothing more of a stage once it is chosen", async () => {
    await toProperty();
    const said = () =>
      Array.from(heading().parentElement!.querySelectorAll("p")).map((p) => p.textContent);
    expect(said()).toEqual([v.stageHint]);
    for (const stage of Object.values(v.stages)) {
      await press(stage);
      expect(said()).toEqual([v.stageHint]);
    }
  });
});

describe("the day and the time", () => {
  const month = (name: string) => screen.getByRole("button", { name });
  const day = (name: RegExp) => screen.getByRole("radio", { name });

  it("is asked for: no day is picked for the visitor", async () => {
    await toVisit();
    expect(document.querySelectorAll('[name="day"]:checked')).toHaveLength(0);
    await press("Book my site visit");
    expect(alerts()).toEqual([t.formErrors.dateMissing]);
    expect(submitVisit).not.toHaveBeenCalled();
    // The first day there is, not the first of the month, which has gone.
    expect(radio("day", "2026-12-10")).toHaveFocus();
    expect(screen.getByRole("radiogroup", { name: "Preferred date" })).toHaveAccessibleDescription(
      t.formErrors.dateMissing,
    );
  });

  it("names each day whole, marks today, and shuts it, the past and Sundays", async () => {
    await toVisit();
    expect(day(/^Wednesday,? 9 December 2026, today$/)).toBeDisabled();
    expect(day(/^Tuesday,? 8 December 2026$/)).toBeDisabled();
    expect(day(/^Sunday,? 13 December 2026$/)).toBeDisabled();
    expect(day(/^Thursday,? 10 December 2026$/)).toBeEnabled();
    expect(day(/^Saturday,? 12 December 2026$/)).toBeEnabled();
  });

  it("turns through three months, and stops at either end without losing the button", async () => {
    await toVisit();
    expect(screen.getByText("December 2026")).toBeVisible();
    expect(month(v.previousMonth)).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(month(v.previousMonth));
    expect(screen.getByText("December 2026")).toBeVisible();
    fireEvent.click(month(v.nextMonth));
    fireEvent.click(month(v.nextMonth));
    expect(screen.getByText("February 2027")).toBeVisible();
    expect(month(v.nextMonth)).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(month(v.nextMonth));
    expect(screen.getByText("February 2027")).toBeVisible();
    expect(month(v.nextMonth)).toBeEnabled();
  });

  it("holds one day across the months", async () => {
    await toVisit();
    pick("day", "2026-12-10");
    fireEvent.click(month(v.nextMonth));
    // Only the month shown is in the page, so a group of radios with nothing
    // picked is what a keyboard comes to: Safari passes over any other.
    expect(document.querySelectorAll('[name="day"]:checked')).toHaveLength(0);
    expect(radio("day", "2026-12-10")).toBeNull();
    expect(screen.getByDisplayValue("2026-12-10")).toHaveAttribute("type", "hidden");
    pick("day", "2027-01-05");
    expect(document.querySelector('[name="date"]')).toHaveValue("2027-01-05");
    fireEvent.click(month(v.previousMonth));
    expect(document.querySelectorAll('[name="day"]:checked')).toHaveLength(0);
    const asked = rows().find(([label]) => label === "Preferred date")!;
    expect(asked[1]!.replace(",", "")).toBe("Tuesday 5 January 2027");
  });

  it("lists the time with its hours", async () => {
    await toVisit();
    pick("time", "Evening");
    expect(rows()).toContainEqual(["Preferred time", `Evening, ${v.times.Evening.hours}`]);
  });
});

describe("the answers beside the form", () => {
  it("are not there until there is one, and fill in as they are given", () => {
    mount();
    expect(screen.queryByRole("region", { name: v.soFar })).toBeNull();
    type("name", "Amal Haddad");
    expect(rows()).toEqual([["Name", "Amal Haddad"]]);
    type("phone", "0501234567");
    expect(rows()).toEqual([
      ["Name", "Amal Haddad"],
      ["Phone (UAE mobile)", "+971 50 123 4567"],
    ]);
    type("name", " ");
    expect(rows()).toEqual([["Phone (UAE mobile)", "+971 50 123 4567"]]);
  });

  it("show only the steps reached: nothing is said of a question not yet asked", async () => {
    await toAddress();
    expect(rows()).toContainEqual(["Address", "Dubai"]);
    expect(rows().flat()).not.toContain("Automation type");
  });

  // Shivanshu, 2026-12-20: "25, Golf Place," over "DAMAC Hills, Dubai".
  it("write the address as one, on two lines, whatever of it is there", async () => {
    await toAddress();
    const address = () => rows().find(([label]) => label === "Address")![1];
    expect(address()).toBe("Dubai");
    type("community", "DAMAC Hills ");
    expect(address()).toBe("DAMAC Hills, Dubai");
    type("street", "Golf Place");
    expect(address()).toBe("Golf Place,\nDAMAC Hills, Dubai");
    type("unit", "25");
    expect(address()).toBe("25, Golf Place,\nDAMAC Hills, Dubai");
    type("street", " ");
    pick("emirate", "Abu Dhabi");
    // The area was one of Dubai's own, so it goes with the emirate.
    expect(address()).toBe("25,\nDAMAC Hills, Abu Dhabi");
    for (const label of ["Emirate", "Community or area", "Home number"])
      expect(rows().flat()).not.toContain(label);
  });

  it("have no titles over them: an Edit says which step it goes back to, to a screen reader", async () => {
    await toVisit();
    expect(list()).not.toHaveTextContent(/0\d/);
    expect(within(list()).queryByText("About you", { ignore: ".visually-hidden" })).toBeNull();
    const edits = within(list()).getAllByRole("button");
    expect(edits.map((button) => button.textContent)).toEqual([
      "Edit About you",
      "Edit Address",
      "Edit Property",
    ]);
    for (const button of edits)
      expect(button.querySelector(".visually-hidden")!.textContent).toMatch(/^ \S/);
  });

  it("count themselves on the closed row a phone has", async () => {
    await toAddress();
    expect(screen.getByText("Your details (3)")).toBeInTheDocument();
  });

  it("go back to a step to change it, and return on Save to where the visitor was", async () => {
    await toVisit();
    await edit("About you");
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(screen.getByText("Editing, then back to step 4")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    type("name", "Amal Saeed");
    await press("Save");
    expect(heading()).toHaveTextContent("When should we come?");
    expect(rows()).toContainEqual(["Name", "Amal Saeed"]);
  });

  it("return to the same place when a second step is changed on the way", async () => {
    await toVisit();
    await edit("About you");
    await edit("Address");
    expect(screen.getByText("Editing, then back to step 4")).toBeVisible();
    await press("Save");
    expect(heading()).toHaveTextContent("When should we come?");
  });

  it("carry on as usual when the step edited is the one the visitor was on", async () => {
    await toVisit();
    await edit("About you");
    await edit("Site visit");
    expect(heading()).toHaveTextContent("When should we come?");
    expect(screen.getByRole("button", { name: "Book my site visit" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Back" })).toBeVisible();
  });

  it("do not let a broken answer be saved", async () => {
    await toVisit();
    await edit("About you");
    type("phone", "12");
    await press("Save");
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(alerts()).toEqual([t.formErrors.phoneInvalid]);
  });

  it("offer no Edit for the step in hand", async () => {
    await toAddress();
    const names = within(list())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(names).toEqual(["Edit About you"]);
  });
});

// Shivanshu, 2026-12-20: once every field of a step is filled in, the next one
// opens without a press of Next. What may not do it is Compliance's list.
describe("moving on by itself", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: [...TIMERS] });
  });

  const beat = () => act(() => jest.advanceTimersByTime(200));
  /** The last digit of a number, from the keyboard. */
  const lastDigit = (number: string) =>
    fireEvent.input(input("phone"), {
      target: { value: number },
      data: number.at(-1),
      inputType: "insertText",
    });
  /** Leaves a field: for empty space, or with whatever was pressed instead. */
  const leaveFor = (name: string, at: Element | null = document.body) => {
    act(() => input(name).focus());
    if (at) fireEvent.pointerDown(at);
    act(() => input(name).blur());
  };
  const ABOUT = "First, how do we reach you?";
  const ADDRESS = "Where is the property?";
  const PROPERTY = "Tell us about the property";
  const VISIT = "When should we come?";
  const tap = (name: string, value: string) => {
    fireEvent.pointerDown(radio(name, value));
    fireEvent.click(radio(name, value));
  };
  /** Everything the first step asks for but the phone number. */
  const fillAbout = () => {
    type("name", "Amal");
    type("organisation", "Haddad Interiors");
    type("email", "amal@example.com");
  };
  /** The two of the third step that start with no answer. */
  const fillProperty = async () => {
    tap("propertyType", "Villa");
    await press("Renovation");
  };
  const fillAddress = () => {
    type("community", "DAMAC Hills");
    type("unit", "25");
    type("street", "Golf Place");
  };

  // WCAG 3.2.2: a form that moves on by itself says so before it does.
  it("is said once, under the first step's heading and before its first field", async () => {
    mount();
    expect(screen.getByText("About a minute in total")).toBeVisible();
    const advice = screen.getByText("Fill in each step and the next one opens.");
    expect(advice).toBeVisible();
    expect(heading().compareDocumentPosition(advice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(advice.compareDocumentPosition(input("name"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    type("name", "Amal");
    type("phone", "0501234567");
    await press("Next");
    expect(advice).not.toBeVisible();
  });

  // A browser can fill in a whole address at a stroke, a moment after a press.
  it("reads the step as it was at the press, not as it was filled in since", async () => {
    await toAddress();
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 1 });
    type("unit", "25");
    type("street", "Golf Place");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    leaveFor("street");
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
  });

  // Shivanshu, 2026-12-20: "we should let the user choose if they want to enter
  // it or not". Leaving one out is said with Next, and with nothing else.
  it.each(["organisation", "email"])(
    "stays while the first step's %s is empty, optional as it is",
    async (name) => {
      mount();
      fillAbout();
      type(name, "");
      lastDigit("0501234567");
      beat();
      expect(heading()).toHaveTextContent(ABOUT);
      leaveFor("phone");
      beat();
      expect(heading()).toHaveTextContent(ABOUT);
      expect(alerts()).toEqual([]);
      await press("Next");
      expect(heading()).toHaveTextContent(ADDRESS);
    },
  );

  it.each([
    ["property type", () => press("Renovation")],
    ["stage", () => tap("propertyType", "Villa")],
  ])("stays while the %s is not chosen, whatever else is", async (_missing, answer) => {
    await toProperty();
    await answer();
    tap("automation", "Wired");
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
    await press("Next");
    expect(heading()).toHaveTextContent(VISIT);
  });

  it.each(["050 123 4567", "50 123 4567", "+971 50 123 4567"])(
    "opens the second step on the last digit of %s, a beat after it",
    (number) => {
      mount();
      fillAbout();
      lastDigit(number.slice(0, -1));
      beat();
      expect(heading()).toHaveTextContent(ABOUT);
      // A number half typed is not yet a wrong one.
      fireEvent.keyDown(input("phone"), { key: "7" });
      lastDigit(number);
      expect(heading()).toHaveTextContent(ABOUT);
      beat();
      expect(heading()).toHaveTextContent(ADDRESS);
      expect(heading()).toHaveFocus();
      expect(trackVisitStep.mock.calls).toEqual([[2]]);
    },
  );

  it("waits for a name, and does not ask for it yet", () => {
    mount();
    fillAbout();
    type("name", "");
    lastDigit("0501234567");
    beat();
    expect(heading()).toHaveTextContent(ABOUT);
    expect(alerts()).toEqual([]);
    type("name", "Amal");
    leaveFor("name");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
  });

  // Either can put in the name, the number and the email all at once.
  it.each([
    ["pasted", { data: null, inputType: "insertFromPaste" }],
    ["filled in by the browser", { data: "0501234567", inputType: "insertText" }],
    ["filled in with nothing said of how", {}],
  ])("leaves a number that was %s to be looked at", async (_how, event) => {
    mount();
    fillAbout();
    fireEvent.input(input("phone"), { target: { value: "0501234567" }, ...event });
    beat();
    expect(heading()).toHaveTextContent(ABOUT);
    await press("Next");
    expect(heading()).toHaveTextContent(ADDRESS);
  });

  it("stays for a mistyped email, and says so", () => {
    mount();
    fillAbout();
    type("email", "amal@");
    lastDigit("0501234567");
    beat();
    expect(heading()).toHaveTextContent(ABOUT);
    expect(alerts()).toEqual([t.formErrors.emailInvalid]);
    type("email", "amal@example.com");
    leaveFor("email");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
  });

  it.each(["Tab", "Enter", "8"])("is called off by a press of %s during the beat", (key) => {
    mount();
    fillAbout();
    lastDigit("0501234567");
    act(() => jest.advanceTimersByTime(100));
    fireEvent.keyDown(input("phone"), { key });
    beat();
    expect(heading()).toHaveTextContent(ABOUT);
  });

  it("moves once when Enter goes on during the beat", async () => {
    mount();
    fillAbout();
    lastDigit("0501234567");
    fireEvent.keyDown(input("phone"), { key: "Enter" });
    await press("Next");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    expect(trackVisitStep.mock.calls).toEqual([[2]]);
  });

  it("goes on from an email that is left for empty space, or by closing a phone's keyboard", () => {
    for (const at of [document.body, null]) {
      const { unmount } = mount();
      fillAbout();
      type("phone", "0501234567");
      leaveFor("email", at);
      expect(heading()).toHaveTextContent(ABOUT);
      beat();
      expect(heading()).toHaveTextContent(ADDRESS);
      unmount();
    }
  });

  it("does not when it is left for anything that can be pressed", async () => {
    await toAddress();
    fillAddress();
    const controls = [
      input("unit"),
      screen.getByText("Street or building"),
      radio("emirate", "Ajman").closest("label")!,
      screen.getByRole("button", { name: "Back" }),
      screen.getByRole("button", { name: "Next" }).firstElementChild ??
        screen.getByRole("button", { name: "Next" }),
      within(list()).getByRole("button", { name: "Edit About you" }),
      screen.getByText(/^Your details/),
    ];
    for (const control of controls) {
      leaveFor("street", control);
      beat();
      expect(heading()).toHaveTextContent(ADDRESS);
    }
    leaveFor("street");
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
  });

  // It can hold the focus, to be read out as its step opens, and is no control.
  it("goes on from a press on the step's own heading, which takes the focus", async () => {
    await toAddress();
    fillAddress();
    act(() => input("street").focus());
    fireEvent.pointerDown(heading());
    act(() => heading().focus());
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
  });

  it("does not for a press inside the chat, whatever it lands on", async () => {
    await toAddress();
    fillAddress();
    const chat = document.body.appendChild(document.createElement("div"));
    chat.dataset["chat"] = "";
    const words = chat.appendChild(document.createElement("p"));
    leaveFor("street", words);
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    chat.remove();
  });

  it("does not when Tab leaves it, even for the browser's own bar", async () => {
    await toAddress();
    fillAddress();
    act(() => input("street").focus());
    fireEvent.keyDown(input("street"), { key: "Tab" });
    act(() => input("street").blur());
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
  });

  it("nor when the focus goes to another field, or the visitor to another tab", async () => {
    await toAddress();
    fillAddress();
    act(() => input("street").focus());
    act(() => input("unit").focus());
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    // The window has lost the focus, and the field has kept it.
    act(() => input("street").focus());
    fireEvent.blur(input("street"));
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
  });

  it("goes on from whichever of the address comes last, a tapped area among them", async () => {
    await toAddress();
    type("unit", "25");
    type("street", "Golf Place");
    leaveFor("street");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    expect(alerts()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 1 });
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
  });

  it("but not from an area chosen by keyboard, whose focus is still in use", async () => {
    await toAddress();
    type("unit", "25");
    type("street", "Golf Place");
    fireEvent.click(screen.getByRole("button", { name: "Palm Jumeirah" }), { detail: 0 });
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    expect(input("community")).toHaveFocus();
  });

  it("goes on from the third step's last question and no other, the one chosen already too", async () => {
    await toProperty();
    await fillProperty();
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
    tap("automation", "Not sure yet");
    beat();
    expect(heading()).toHaveTextContent(VISIT);
  });

  it("never for an arrow or a space, which click a tile as a press does", async () => {
    await toProperty();
    await fillProperty();
    for (const key of ["ArrowLeft", " "]) {
      fireEvent.keyDown(radio("automation", "Not sure yet"), { key });
      fireEvent.click(radio("automation", "Wireless"), { detail: 0 });
      beat();
    }
    expect(radio("automation", "Wireless")).toBeChecked();
    expect(heading()).toHaveTextContent(PROPERTY);
  });

  it("starts its beat again at a second tile", async () => {
    await toProperty();
    await fillProperty();
    tap("automation", "Wired");
    act(() => jest.advanceTimersByTime(150));
    tap("automation", "Wireless");
    act(() => jest.advanceTimersByTime(150));
    expect(heading()).toHaveTextContent(PROPERTY);
    act(() => jest.advanceTimersByTime(50));
    expect(heading()).toHaveTextContent(VISIT);
    expect(radio("automation", "Wireless")).toBeChecked();
  });

  it("never leaves a step come back to until something in it is changed", async () => {
    await toProperty();
    await fillProperty();
    await press("Back");
    leaveFor("street");
    beat();
    expect(heading()).toHaveTextContent(ADDRESS);
    type("street", "Golf Vista");
    leaveFor("street");
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
    await press("Next");
    await press("Back");
    tap("automation", "Not sure yet");
    beat();
    expect(heading()).toHaveTextContent(PROPERTY);
    tap("automation", "Wired");
    beat();
    expect(heading()).toHaveTextContent(VISIT);
  });

  it("goes back to where the visitor was, from an answer changed on the way", async () => {
    await toVisit();
    await edit("About you");
    fillAbout();
    lastDigit("0551234567");
    beat();
    expect(heading()).toHaveTextContent(VISIT);
    expect(rows()).toContainEqual(["Phone (UAE mobile)", "+971 55 123 4567"]);
  });

  it("never sends the form: the last step waits for its button", async () => {
    await toSend();
    tap("time", "Morning");
    fireEvent.pointerDown(document.body);
    act(() => jest.advanceTimersByTime(60_000));
    expect(heading()).toHaveTextContent(VISIT);
    expect(submitVisit).not.toHaveBeenCalled();
  });

  // A finger already on its way to Next would press the next step's instead.
  it.each([
    ["at once", 0],
    ["a second late, on a slow phone", 1000],
  ])("holds Next once the step is drawn, %s, and never after a press of it", async (_, late) => {
    // jsdom stamps an event with the real date; a browser, with this clock.
    const clock = jest
      .spyOn(Event.prototype, "timeStamp", "get")
      .mockImplementation(() => performance.now());
    try {
      await toProperty();
      await press("Back");
      await press("Next");
      expect(heading()).toHaveTextContent(PROPERTY);
      await fillProperty();
      tap("automation", "Wired");
      // Called as the move is made, so what it takes goes before the drawing.
      trackVisitStep.mockImplementationOnce(() => jest.advanceTimersByTime(late));
      beat();
      expect(heading()).toHaveTextContent(VISIT);
      const button = screen.getByRole("button", { name: "Book my site visit" });
      await press("Book my site visit");
      expect(alerts()).toEqual([]);
      expect(button).toBeEnabled();
      act(() => jest.advanceTimersByTime(700));
      await press("Book my site visit");
      expect(alerts()).toEqual([t.formErrors.dateMissing]);
    } finally {
      clock.mockRestore();
    }
  });

  it("does nothing once the page is left", () => {
    const { unmount } = mount();
    fillAbout();
    lastDigit("0501234567");
    unmount();
    beat();
    expect(trackVisitStep).not.toHaveBeenCalled();
  });
});

// Shivanshu, 2026-12-20: the card changes length into a step, not at a stroke.
describe("the card's height", () => {
  const animate = jest.fn();
  const cancel = jest.fn();
  let heights: number[];
  let calm: boolean;
  beforeEach(() => {
    animate.mockReset();
    cancel.mockReset();
    heights = [];
    calm = false;
    Object.assign(Element.prototype, { animate, getAnimations: () => [{ cancel }] });
    jest
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(() => heights.shift() ?? 0);
    window.matchMedia = jest.fn(() => ({ matches: calm }) as MediaQueryList);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    for (const name of ["animate", "getAnimations"])
      delete (Element.prototype as unknown as Record<string, unknown>)[name];
    delete (window as Partial<Window>).matchMedia;
  });

  it("goes from the step left to the step opened, in under 400ms", async () => {
    heights = [560, 790];
    await toAddress();
    expect(animate).toHaveBeenCalledTimes(1);
    const [frames, { duration }] = animate.mock.calls[0]!;
    expect(frames).toEqual({ height: ["560px", "790px"] });
    expect(duration).toBeLessThan(400);
    expect(animate.mock.instances[0]).toBe(document.querySelector("form")!.parentElement);
    // One still running would be what the new height was read through.
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("does not move for an answer, or for a step that stays", async () => {
    heights = [560, 790];
    await toAddress();
    heights = [790, 900];
    type("community", "Al Barari");
    await press("Next");
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("shrinks into the confirmation as well", async () => {
    submitVisit.mockResolvedValue(OK);
    await toSend();
    heights = [700, 380];
    await press("Book my site visit");
    expect(animate.mock.calls.at(-1)![0]).toEqual({ height: ["700px", "380px"] });
  });

  it("changes at once for a visitor who asked for less motion", async () => {
    calm = true;
    heights = [560, 790];
    await toAddress();
    expect(heading()).toHaveTextContent("Where is the property?");
    expect(animate).not.toHaveBeenCalled();
  });
});

describe("sending it", () => {
  it("posts every answer, the page's language, and the trap empty", async () => {
    submitVisit.mockResolvedValue(OK);
    await toSend();
    await press("Book my site visit");
    const data = submitVisit.mock.calls[0]![1] as FormData;
    expect(Object.fromEntries(data)).toEqual({
      name: "Amal Haddad",
      organisation: "",
      phone: "050 123 4567",
      email: "",
      emirate: "Dubai",
      community: "Palm Jumeirah",
      unit: "Villa 24",
      street: "Golf Place",
      stage: "",
      automation: "Not sure yet",
      date: "2026-12-10",
      // The calendar's own radio, which the server has no field for.
      day: "2026-12-10",
      time: "Morning",
      [LOCALE_FIELD]: "en",
      [HONEYPOT_FIELD]: "",
    });
  });

  it("says the day is asked for and not booked, with the focus on it", async () => {
    submitVisit.mockResolvedValue(OK);
    await toSend();
    await press("Book my site visit");
    expect(heading()).toHaveTextContent("Your site visit is pencilled in, Amal.");
    expect(heading()).toHaveFocus();
    const said = screen.getByText(/^You asked for/);
    expect(said.textContent!.replace(/\u00a0/g, " ")).toMatch(
      /^You asked for Thursday,? 10 December 2026, in the morning \(9am to 12pm\)\. We’ll call or message you on \+971 50 123 4567 within 6 hours to confirm it\. Nothing is fixed until we have agreed it with you\.$/,
    );
    expect(heading()).toHaveAccessibleDescription(said.textContent!);
    expect(screen.getByRole("link", { name: t.backHome })).toHaveAttribute("href", "/");
  });

  it("says it will email, where there is no number to call", async () => {
    submitVisit.mockResolvedValue({ ...OK, phone: "", email: "amal@example.com" });
    await toSend();
    await press("Book my site visit");
    const said = screen.getByText(/^You asked for/);
    expect(said).toHaveTextContent(
      "We’ll email you at amal@example.com within 6 hours to confirm it.",
    );
    expect(said).not.toHaveTextContent("call or message");
  });

  it("is one lead, and the answers stay to be read but not changed", async () => {
    submitVisit.mockResolvedValue(OK);
    await toSend();
    await press("Book my site visit");
    expect(trackLead.mock.calls).toEqual([["visit_form"]]);
    expect(rows()).toContainEqual(["Address", "Villa 24, Golf Place,\nPalm Jumeirah, Dubai"]);
    expect(within(list()).queryByRole("button")).toBeNull();
  });

  it("holds to one send however often it is pressed", async () => {
    let answer!: (state: ContactState) => void;
    submitVisit.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await toSend();
    await press("Book my site visit");
    fireEvent.submit(document.querySelector("form")!);
    await press("Sending");
    expect(submitVisit).toHaveBeenCalledTimes(1);
    await act(async () => answer(OK));
    expect(heading()).toHaveTextContent("pencilled in");
  });

  it("goes to the step the server refused, with its words, and the rest as it was", async () => {
    submitVisit.mockResolvedValue({
      status: "invalid",
      fieldErrors: { community: t.formErrors.communityMissing, date: t.formErrors.dateInvalid },
      values: {},
    });
    await toSend();
    await press("Book my site visit");
    expect(heading()).toHaveTextContent("Where is the property?");
    expect(alerts()).toEqual([t.formErrors.communityMissing]);
    expect(input("community")).toHaveFocus();
    expect(input("community")).toHaveValue("Palm Jumeirah");
    await press("Save");
    // Back where it was sent from, with the day's own error still to be seen.
    expect(heading()).toHaveTextContent("When should we come?");
    expect(radio("day", "2026-12-10")).toBeChecked();
  });

  // Edit, spoil an answer, and step away again without Save.
  it("looks every step over before it goes, not only the last", async () => {
    await toSend();
    await edit("About you");
    type("phone", "12");
    await edit("Site visit");
    await press("Book my site visit");
    expect(submitVisit).not.toHaveBeenCalled();
    expect(heading()).toHaveTextContent("First, how do we reach you?");
    expect(alerts()).toEqual([t.formErrors.phoneInvalid]);
    expect(input("phone")).toHaveFocus();
  });

  describe.each([
    ["the server says it did not go", () => Promise.resolve({ status: "failed", values: {} })],
    ["the connection drops", () => Promise.reject(new Error("offline"))],
  ])("when %s", (_case, answer) => {
    it("says so, offers WhatsApp, and keeps every answer", async () => {
      submitVisit.mockImplementation(answer);
      await toSend();
      await press("Book my site visit");
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(/^That didn’t send\. Message us on WhatsApp/);
      const link = within(alert).getByRole("link", { name: /\(opens in a new tab\)$/ });
      expect(link).toHaveAttribute(
        "href",
        `https://wa.me/${SITE_SETTINGS.contact.whatsapp}?text=${encodeURIComponent(VISIT_PAGE.failedMessage)}`,
      );
      expect(radio("day", "2026-12-10")).toBeChecked();
      expect(radio("time", "Morning")).toBeChecked();
      expect(input("name")).toHaveValue("Amal Haddad");
      expect(trackLead).not.toHaveBeenCalled();
    });

    it("can be sent again, and the failure goes as it is", async () => {
      submitVisit.mockImplementationOnce(answer).mockResolvedValueOnce(OK);
      await toSend();
      await press("Book my site visit");
      await press("Book my site visit");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(heading()).toHaveTextContent("pencilled in");
    });
  });

  it("says when it is the limit and not a fault", async () => {
    submitVisit.mockResolvedValue({ status: "failed", reason: "rate-limited", values: {} });
    await toSend();
    await press("Book my site visit");
    expect(screen.getByRole("alert")).toHaveTextContent(t.form.rateLimited);
  });
});

describe("what is recorded", () => {
  it("is neither the form nor the answers beside it: Clarity masks both", async () => {
    await toAddress();
    for (const el of [
      document.querySelector("form")!,
      screen.getByRole("region", { name: v.soFar }),
    ])
      expect(el.closest('[data-clarity-mask="true"]')).not.toBeNull();
  });

  it("nor the confirmation, which says a name and a number back", async () => {
    submitVisit.mockResolvedValue(OK);
    await toSend();
    await press("Book my site visit");
    expect(heading().closest('[data-clarity-mask="true"]')).not.toBeNull();
  });
});

describe("on an Arabic page", () => {
  const ar = ui("ar");
  beforeEach(() => {
    mockPathname = "/ar/visit";
  });

  it("offers Arabic areas, sends the English values the server checks, and says its language", async () => {
    submitVisit.mockResolvedValue(OK);
    mount();
    type("name", "أمل");
    type("phone", "0501234567");
    await press(ar.visit.next);
    fireEvent.click(screen.getByRole("button", { name: "نخلة جميرا" }));
    fireEvent.click(screen.getByText(ar.visit.emirates.Dubai, { selector: "label" }));
    type("unit", "فيلا 24");
    type("street", "جولف بليس");
    await press(ar.visit.next);
    fireEvent.click(screen.getByText(ar.visit.propertyTypes.Villa, { selector: "label" }));
    await press(ar.visit.next);
    pick("day", "2026-12-10");
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
    });
    const data = submitVisit.mock.calls[0]![1] as FormData;
    expect(data.get("community")).toBe("نخلة جميرا");
    expect(data.get("emirate")).toBe("Dubai");
    expect(data.get("propertyType")).toBe("Villa");
    expect(data.get(LOCALE_FIELD)).toBe("ar");
    expect(screen.getByRole("link", { name: ar.backHome })).toHaveAttribute("href", "/ar");
  });

  it("keeps a number and an address running left to right", () => {
    mount();
    type("phone", "0501234567");
    expect(input("phone")).toHaveAttribute("dir", "ltr");
    expect(input("email")).toHaveAttribute("dir", "ltr");
    const said = within(screen.getByRole("region", { name: ar.visit.soFar })).getAllByText(
      "+971 50 123 4567",
    );
    for (const number of said) expect(number).toHaveAttribute("dir", "ltr");
  });
});
