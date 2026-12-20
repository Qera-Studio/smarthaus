// /visit, where a site visit is asked for. Its option lists, error messages
// and confirmation stay in code beside the server action that checks them, as
// the enquiry form's do; its name, email and phone fields are the contact
// page's.
import type { ProcessLayout } from "../types";
import {
  list,
  obj,
  optional,
  paragraphs,
  plain,
  seoField,
  singleton,
  str,
  txt,
  type SchemaField,
} from "./primitives";

/** How many pictures each Process grid has room for. */
export const IMAGES_PER_LAYOUT: Readonly<Record<ProcessLayout, number>> = {
  intro: 0,
  portraitLead: 2,
  wideRight: 1,
  bannerSplit: 2,
  stacked: 1,
  offsetPair: 2,
};

const LAYOUT_TITLES: Readonly<Record<ProcessLayout, string>> = {
  intro: "Intro: text only",
  portraitLead: "Portrait, then text over a picture (2 pictures)",
  wideRight: "Text, then one wide picture (1 picture)",
  bannerSplit: "Banner, then text and a picture (2 pictures)",
  stacked: "Text over a full-width picture (1 picture)",
  offsetPair: "Wide picture and text, then an offset picture (2 pictures)",
};

/** The Process sheet's picture count must fit its grid. */
export function processRule(
  value: { layout?: ProcessLayout; images?: unknown[] } | undefined,
): true | string {
  if (!value?.layout) return true;
  const want = IMAGES_PER_LAYOUT[value.layout];
  const have = value.images?.length ?? 0;
  return have === want || `This layout has room for ${want} picture(s); it has ${have}.`;
}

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
    field("unit", "Home number field"),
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
  // The six sheets under the form (Shivanshu, 2026-12-20, from the homepage).
  obj("process", "Process sheets, under the form", [
    str("heading", "Heading"),
    str("stepLabel", 'Before each step number ("Step")'),
    list("pages", "Sheets", {
      ...obj(
        "sheet",
        "Sheet",
        [
          plain("id", "Id"),
          optional(plain("step", "Step number, e.g. 01")),
          str("title", "Title"),
          paragraphs("body", "Paragraphs"),
          str("duration", "Duration, as shown"),
          plain("layout", "Layout", {
            options: {
              list: Object.entries(LAYOUT_TITLES).map(([value, title]) => ({ value, title })),
            },
          }),
          optional(list("images", "Pictures", { name: "figure", type: "figure" })),
        ],
        "title",
      ),
      validation: (rule) => rule.custom((value) => processRule(value as never)),
    }),
  ]),
]);
