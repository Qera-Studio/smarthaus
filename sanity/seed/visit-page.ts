// Seed for the visitPage document (checklist 40): the steps and their wording
// are Shivanshu's design of 2026-12-20. The visit's facts are confirmed:
// about 90 minutes, a technician and a technical lead, a fixed and itemised
// price after it. The day is asked for, never booked: a
// person confirms it within 6 hours, by phone or by email (Shivanshu,
// 2026-12-21, for every website enquiry).
import type { VisitPage } from "../../src/sanity/types";

export const VISIT_PAGE: VisitPage = {
  seo: {
    title: "Book a smart home site visit in Dubai",
    absolute: false,
    description:
      "Book a site visit in Dubai. A technician and a technical lead spend about 90 minutes in your home, then send a fixed, itemised proposal within 48 hours.",
    index: true,
  },
  title: "Let us visit you",
  standfirst:
    "Book a smart home site visit, anywhere in the UAE. A technician and a technical lead spend about 90 minutes in your home, then send you a fixed, itemised proposal within 48 hours.",
  steps: {
    about: {
      name: "About you",
      heading: "First, how do we reach you?",
      hint: "About a minute in total",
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
    unit: { label: "Home number", placeholder: "Villa 24" },
    street: { label: "Street or building", placeholder: "Golf Place" },
    propertyType: { label: "Property type" },
    stage: { label: "Property stage" },
    automation: { label: "Automation type" },
    date: { label: "Preferred date" },
    time: { label: "Preferred time" },
  },
  confirmNote:
    "We’ll reply within 6 hours to confirm the day and the exact time with you, before anyone comes over.",
  privacyLead:
    "We use these details to arrange and carry out your site visit, and to send you the proposal that follows, and nothing else. Read how we handle",
  submit: "Book my site visit",
  sending: "Sending",
  failedMessage: "Hi, I tried to ask for a site visit on your website and it did not send.",
  process: {
    heading: "How a job runs",
    stepLabel: "Step",
    pages: [
      {
        id: "cycle",
        title: "From the first visit to the years after it",
        body: [
          "It takes five steps. A technician assesses the house, you get a fixed itemised price within 48 hours, and the installation happens while you carry on living there.",
          "At handover we set the system up with you and train everyone who will use it, then leave a full record of what went in and where. After that you have one number to call.",
          "You see the price before the work starts and the documentation before we leave. Nothing in this process arrives as a surprise.",
        ],
        duration: "3 days",
        layout: "intro",
        images: [],
      },
      {
        id: "site-assessment",
        step: "01",
        title: "Site visit",
        body: [
          "A technician visits, checks your cabling, network and existing systems, and listens to how you use the house.",
        ],
        duration: "90 minutes",
        layout: "portraitLead",
        images: [
          {
            src: "/hero/process/1.1.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician checking a door frame with a meter while a colleague takes notes on a tablet",
          },
          {
            src: "/hero/process/1.2.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician at a villa's gate with a plan on a tablet, showing the owner where things will go",
          },
        ],
      },
      {
        id: "proposal",
        step: "02",
        title: "Proposal",
        body: [
          "A fixed, itemised price within 48 hours. Every device, every hour of work, written down.",
        ],
        duration: "48 hours",
        layout: "wideRight",
        images: [
          {
            src: "/hero/process/2.1.jpg",
            width: 2048,
            height: 2048,
            alt: "A hand drawing a room's plan on a tablet with a stylus",
          },
        ],
      },
      {
        id: "installation",
        step: "03",
        title: "Installation",
        body: [
          "Two to three days for a smaller system, four to five for a full villa. You stay in the house throughout.",
        ],
        duration: "2 to 5 days",
        layout: "bannerSplit",
        images: [
          {
            src: "/hero/process/3.1.jpg",
            width: 1817,
            height: 2272,
            alt: "An installer fitting a bronze switch plate into a wall",
          },
          {
            src: "/hero/process/3.2.jpg",
            width: 1817,
            height: 2272,
            alt: "An installer in a hard hat fitting a speaker into a ceiling",
          },
        ],
      },
      {
        id: "handover",
        step: "04",
        title: "Handover",
        body: [
          "We set it up with you, train everyone who'll use it, and leave a full record of what was installed and where.",
        ],
        duration: "1 day",
        layout: "stacked",
        images: [
          {
            src: "/hero/process/4.1.jpg",
            width: 2560,
            height: 1440,
            alt: "A technician going over a floor plan with the owner at a table",
          },
        ],
      },
      {
        id: "care",
        step: "05",
        title: "Care",
        body: ["Maintenance, updates and one number to call, for as long as you want us."],
        duration: "365 days",
        layout: "offsetPair",
        images: [
          {
            src: "/hero/process/5.1.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician cleaning a camera under a villa's eaves",
          },
          {
            src: "/hero/process/5.2.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician testing a distribution board with a meter",
          },
        ],
      },
    ],
  },
};
