// Seed for the visitPage document (checklist 40): the steps and their wording
// are Shivanshu's design of 2026-12-20. The visit's facts are confirmed: free,
// about 90 minutes, a technician and a technical lead, a fixed and itemised
// price after it. The day is asked for, never booked, and no reply time is
// promised: a person confirms it, by phone or by email.
import type { VisitPage } from "../../src/sanity/types";

export const VISIT_PAGE: VisitPage = {
  seo: {
    title: "Book a free smart home site visit in Dubai",
    absolute: false,
    description:
      "Book a free site visit in Dubai. A technician and a technical lead spend about 90 minutes in your home, then send a fixed, itemised proposal within 48 hours.",
    index: true,
  },
  title: "Let us visit you",
  standfirst:
    "Book a free smart home site visit in Dubai. A technician and a technical lead spend about 90 minutes in your home, then send you a fixed, itemised proposal within 48 hours.",
  steps: {
    about: {
      name: "About you",
      heading: "First, how do we reach you?",
      // The advice WCAG 3.2.2 asks for, before the first field.
      hint: "The next step opens by itself",
    },
    address: {
      name: "Address",
      heading: "Where is the property?",
      hint: "Two more after this",
    },
    property: {
      name: "Property",
      heading: "Tell us about the property",
      hint: "Nearly there",
    },
    visit: {
      name: "Site visit",
      heading: "When should we come?",
      hint: "Last step",
    },
  },
  fields: {
    company: { label: "Company", placeholder: "Leave blank for a private home" },
    emirate: { label: "Emirate" },
    community: { label: "Community or area", placeholder: "Start typing, or pick one below" },
    unit: { label: "Villa or unit number", placeholder: "Villa 24" },
    street: { label: "Street or building", placeholder: "Golf Place" },
    propertyType: { label: "Property type" },
    stage: { label: "Property stage" },
    automation: { label: "Automation type" },
    date: { label: "Preferred date" },
    time: { label: "Preferred time" },
  },
  confirmNote: "We’ll confirm the day and the exact time with you before anyone comes over.",
  privacyLead:
    "We use these details to arrange and carry out your site visit and nothing else. Read how we handle",
  submit: "Book my site visit",
  sending: "Sending",
  failedMessage: "Hi, I tried to ask for a site visit on your website and it did not send.",
};
