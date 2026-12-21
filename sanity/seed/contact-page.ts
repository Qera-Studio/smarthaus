// Seed for the contactPage document, verbatim from src/app/contact/page.tsx
// and ContactForm.tsx on 2026-11-11.
//
// Every answer is confirmed (2026-11-19): the visit is free and the founding
// year is 2019, as /faq says, so /contact emits its questions as FAQPage
// structured data.
import type { ContactPage } from "../../src/sanity/types";

export const CONTACT_PAGE: ContactPage = {
  seo: {
    title: "Contact our smart home team in Dubai | Smarthaus",
    absolute: true,
    description:
      "Call, WhatsApp or email our team in Dubai, or send us your question and we will call you back during business hours. Our office is in Al Barsha First.",
    index: true,
  },
  title: "Contact our team in Dubai",
  standfirst:
    "Ask us anything about your home, or about a system you already have. Call, message or write to us, or send your question here and we’ll call you back during business hours.",
  formHeading: "Your details",
  channelsHeading: "Get in touch",
  channels: {
    phone: "Phone",
    email: "Email",
    whatsapp: "WhatsApp",
    whatsappMessage: "Hi, I would like to talk about smart home automation.",
  },
  locationHeading: "Location",
  locationPhoto: {
    // An AI image of Shivanshu's own (2026-12-19), in place of the stock one.
    src: "/contact-dubai-skyline.jpg",
    width: 1920,
    height: 2560,
    alt: "The Burj Khalifa and the towers of Downtown Dubai in golden light, seen over sand-coloured villas and date palms",
  },
  directions: "Get directions",
  faqHeading: "Frequently asked questions",
  faqs: [
    {
      question: "Is the visit an obligation?",
      answer:
        "No. The site visit is free. If you decide not to go ahead, you keep the report and owe us nothing.",
    },
    {
      question: "What happens during the visit?",
      answer:
        "A technician and a technical lead spend about 90 minutes in your home. They check your cabling, network and any systems you already have, go room by room to see what is possible, and ask how you actually use the house. You will have a fixed, itemised proposal within 48 hours.",
    },
    {
      question: "Do I need to be renovating?",
      answer:
        "No. Most of our work happens in homes people are living in. Some things need new cabling, and we will tell you exactly which ones before you commit to anything.",
    },
    {
      question: "Is Smarthaus a new company?",
      answer:
        "No. Smarthaus is the home division of Maple Technologies Security Systems LLC, a SIRA-licensed Dubai company operating since 2019. Same team, same licence, same accountability.",
    },
    {
      question: "Do you work outside Dubai?",
      answer:
        "We work in all seven emirates. Outside Dubai, tell us where the home is and we will confirm what we can install before we visit.",
    },
  ],
  form: {
    name: { label: "Name", placeholder: "enter full name" },
    email: { label: "Email", placeholder: "enter email" },
    phone: { label: "Phone (UAE mobile)", placeholder: "enter phone number" },
    community: { label: "Community", placeholder: "eg. Dubai Hills" },
    interest: { label: "What are you looking for?" },
    message: { label: "Message", placeholder: "enter message" },
    submit: "Send your message",
    sending: "Sending",
    failedMessage: "Hi, I tried the enquiry form on your site and it did not send.",
    sentMessage: "Hi, I just sent you my details through your website.",
  },
};
