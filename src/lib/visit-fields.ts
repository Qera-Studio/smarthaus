/**
 * The site-visit form's closed lists and its fields, with no Zod in sight, as
 * ./contact-fields is for the enquiry form: the browser reads these, and the
 * server checks every answer against the same ones. The value is the English
 * label, which is what the lead email says; a page's own words for it are in
 * src/content/ui.ts.
 */

/** Every emirate the form offers. Dubai is chosen until the visitor says otherwise. */
export const EMIRATES = [
  "Abu Dhabi",
  "Dubai",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
] as const;
export type Emirate = (typeof EMIRATES)[number];

export const PROPERTY_TYPES = [
  "Villa",
  "Townhouse",
  "Apartment",
  "Penthouse",
  "Commercial",
  "Other",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** In the order a home goes through them: the slider's four stops. */
export const STAGES = ["Under construction", "Renovation", "Ready", "Existing property"] as const;
export type Stage = (typeof STAGES)[number];

/**
 * Not sure is chosen until the visitor says otherwise: with a kind of system
 * preselected, nobody reading the lead could tell who had picked it.
 */
export const AUTOMATIONS = ["Wired", "Wireless", "Not sure yet"] as const;
export type Automation = (typeof AUTOMATIONS)[number];

export const TIMES = ["Morning", "Afternoon", "Evening", "Any time"] as const;
export type VisitTime = (typeof TIMES)[number];

/** The longest a company, a unit or a street can be. */
export const VISIT_MAX = 120;

/**
 * This form's honeypot. Not the enquiry form's `company`: this form asks for a
 * real company, and a browser filling that in could fill the trap beside it,
 * which would throw the visit away and tell the visitor it had been sent.
 */
export const VISIT_HONEYPOT_FIELD = "website";

/** The fields each step asks for, in the order the eye meets them. */
export const VISIT_STEPS = [
  { id: "about", fields: ["name", "organisation", "phone", "email"] },
  { id: "address", fields: ["emirate", "community", "unit", "street"] },
  { id: "property", fields: ["propertyType", "stage", "automation"] },
  { id: "visit", fields: ["date", "time"] },
] as const;

export type VisitField = (typeof VISIT_STEPS)[number]["fields"][number];
export const VISIT_FIELDS: readonly VisitField[] = VISIT_STEPS.flatMap((step) => [...step.fields]);

/** Every answer as the form holds it: "" until it is given. */
export type VisitValues = Record<VisitField, string>;

/** What the form opens with: the answers that are already true of most visitors. */
export const VISIT_START: VisitValues = {
  name: "",
  organisation: "",
  phone: "",
  email: "",
  emirate: "Dubai",
  community: "",
  unit: "",
  street: "",
  propertyType: "",
  stage: "",
  automation: "Not sure yet",
  date: "",
  time: "Any time",
};
