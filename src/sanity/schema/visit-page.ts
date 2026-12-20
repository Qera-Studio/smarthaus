// /visit, where a site visit is asked for. Its option lists, error messages
// and confirmation stay in code beside the server action that checks them, as
// the enquiry form's do; its name, email and phone fields are the contact
// page's.
import { obj, seoField, singleton, str, txt, type SchemaField } from "./primitives";

const step = (name: string, title: string): SchemaField =>
  obj(name, title, [
    str("name", "Short name", {
      description:
        "Read out on the step's Edit link. The address's is also its label in the list of answers.",
    }),
    str("heading", "Heading"),
    str("hint", "Line beside the step number"),
  ]);

const choice = (name: string, title: string): SchemaField =>
  obj(name, title, [str("label", "Label")]);

const field = (name: string, title: string): SchemaField =>
  obj(name, title, [str("label", "Label"), str("placeholder", "Placeholder")]);

export const visitPage = singleton("visitPage", "Site visit page", [
  seoField,
  str("title", "Heading"),
  txt("standfirst", "Standfirst"),
  obj("steps", "Steps", [
    step("about", "1. How to reach them"),
    step("address", "2. Where it is"),
    step("property", "3. The property"),
    step("visit", "4. The day"),
  ]),
  obj("fields", "Fields", [
    field("company", "Company field"),
    choice("emirate", "Emirate"),
    field("community", "Community field"),
    field("unit", "Unit field"),
    field("street", "Street field"),
    choice("propertyType", "Property type"),
    choice("stage", "Property stage"),
    choice("automation", "Automation type"),
    choice("date", "Day"),
    choice("time", "Time of day"),
  ]),
  txt("confirmNote", "Note under the times", {
    description:
      "Says that a person confirms the day: nothing on this page books a visit by itself.",
  }),
  txt("privacyLead", "Privacy notice, before the link", {
    description:
      "What the details are for, above the send button. The link after it is the enquiry forms', from the consent wording.",
  }),
  str("submit", "Send button"),
  str("sending", "Send button, while sending"),
  txt("failedMessage", "WhatsApp message after a failed send"),
]);
