// Seed for the siteSettings document, verbatim from the constants it replaced
// (src/lib/contact.ts, src/lib/nav-links.ts, the footer, the contact strip,
// src/lib/metadata.ts) on 2026-11-11. The address is the trade licence's,
// confirmed 2026-09-26. Instagram, Facebook and LinkedIn are the brand's own
// profiles and the hours are its own (Shivanshu, 2026-11-20). X has no
// profile yet: it stays marked pending, and says so.
import type { SiteSettings } from "../../src/sanity/types";

export const SITE_SETTINGS: SiteSettings = {
  contact: {
    phoneE164: "+971543755150",
    phoneDisplay: "+971 54 375 5150",
    whatsapp: "971543755150",
    email: "hello@smarthaus.ae",
    addressLines: [
      "The Iridium, 2nd Floor, Office 225,",
      "Umm Suqeim St, Al Barsha First,",
      "Dubai",
    ],
    mapsUrl: "https://maps.app.goo.gl/6TaV1nqiKs5StD566",
    locality: "Dubai, U.A.E.",
    // Shivanshu, 2026-11-20.
    hours: {
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "09:00",
      closes: "18:00",
    },
  },
  identity: {
    legalName: "Maple Technologies Security Systems LLC",
    tradingAs: "Smarthaus",
    tradeLicence: "897839",
    siraLicence: "SSP202210037219",
    licensingAuthority: "Dubai, UAE",
  },
  announcement: { call: "call us at", mail: "mail us at", whatsapp: "whatsapp at" },
  footer: {
    tagline: "One team for everything that runs your home",
    parent: "Brand by Maple Technologies Security Systems LLC",
    parentHref: "https://www.mapletech.ae",
    newsletterTitle: "Stay up to date",
    newsletterSubtitle: "New articles from the blog, by email",
    newsletterPlaceholder: "Enter email",
    newsletterSubmit: "Submit",
    newsletterNote: "Newsletter opens soon.",
    contactTitle: "Talk to us",
    pagesTitle: "Pages",
    installTitle: "What we install",
    askTitle: "Ask your AI about Smarthaus",
    askQuestion:
      "What does Smarthaus (smarthaus.ae) do in Dubai, and what is working with them like?",
    copyright: "© 2026. Maple Technologies Security Systems LLC. All rights reserved",
    credit: "Built by Qera Studio",
    creditHref: "https://www.qera.studio",
  },
  // No Solutions: /solutions is a coming-soon page, out of every menu
  // (Shivanshu, 2026-12-12). "What we install" is the nav's solutions.
  pageLinks: [
    { href: "/packages", label: "Packages" },
    { href: "/about", label: "About" },
    { href: "/faq", label: "FAQs" },
    { href: "/blog", label: "Articles" },
    { href: "/contact", label: "Contact" },
  ],
  legalLinks: [
    { href: "/terms", label: "Terms" },
    { href: "/privacy", label: "Privacy" },
    { href: "/accessibility", label: "Accessibility" },
    { href: "/cookie-preferences", label: "Cookie preferences" },
  ],
  socials: [
    { id: "whatsapp", label: "Smarthaus on WhatsApp", href: "https://wa.me/971543755150" },
    {
      id: "instagram",
      label: "Smarthaus on Instagram",
      href: "https://www.instagram.com/smarthaus.dxb/",
    },
    {
      id: "facebook",
      label: "Smarthaus on Facebook",
      href: "https://www.facebook.com/profile.php?id=61596663210810",
    },
    {
      id: "x",
      label: "Smarthaus on X (profile coming soon)",
      href: "https://x.com/",
      pending: true,
    },
    {
      id: "linkedin",
      label: "Smarthaus on LinkedIn",
      href: "https://www.linkedin.com/company/smarthaus-smart-home-automation",
    },
    // Shivanshu, 2026-12-12, with the marks (both profiles exist since 2026-11-20).
    {
      id: "tiktok",
      label: "Smarthaus on TikTok",
      href: "https://www.tiktok.com/@smarthaus.home.aut",
    },
    {
      id: "snapchat",
      label: "Smarthaus on Snapchat",
      href: "https://www.snapchat.com/add/smarthaus.ae",
    },
  ],
  solutionsMenu: {
    items: [
      {
        id: "cameras",
        label: "Cameras",
        image: {
          src: "/hero/navBar/cameras.jpg",
          width: 1817,
          height: 2272,
          alt: "A villa's terrace and pool, with a camera under the eaves",
        },
      },
      {
        id: "lighting",
        label: "Lighting",
        image: {
          src: "/hero/navBar/lighting.jpg",
          width: 1817,
          height: 2272,
          alt: "A pool and garden lit at night in front of a villa",
        },
      },
      {
        id: "audio",
        label: "Audio",
        image: {
          src: "/hero/navBar/audio.jpg",
          width: 1817,
          height: 2272,
          alt: "Speakers under a terrace roof, over loungers beside a pool at dusk",
        },
      },
      {
        id: "ac",
        label: "AC",
        image: {
          src: "/hero/navBar/ac.jpg",
          width: 1817,
          height: 2272,
          alt: "A living room cooled through a slot in the ceiling, its glass doors open to the pool",
        },
      },
      {
        id: "garage",
        label: "Garage",
        image: {
          src: "/hero/navBar/garage.jpg",
          width: 1817,
          height: 2272,
          alt: "A white villa with a dark garage door at the end of a pale driveway",
        },
      },
      {
        id: "smart-lock",
        label: "Smart lock",
        image: {
          src: "/hero/navBar/smart_lock.jpg",
          width: 1817,
          height: 2272,
          alt: "A tall stone entrance lit at dusk, a wooden door at its end",
        },
      },
      {
        id: "wall-controller",
        label: "Wall controller",
        image: {
          src: "/hero/navBar/wall_controller.jpg",
          width: 1817,
          height: 2272,
          alt: "A panel on a wall showing the curtains, a double-height living room beyond",
        },
      },
      {
        id: "curtains",
        label: "Curtains",
        image: {
          src: "/hero/navBar/curtains.jpg",
          width: 1817,
          height: 2272,
          alt: "A bedroom with floor-to-ceiling curtains drawn back from a window at dusk",
        },
      },
    ],
  },
  seo: {
    defaultTitle: "Smarthaus | Home Automation and Security in Dubai",
    defaultDescription:
      "Cameras, entry, audio and home automation for Dubai villas, installed, connected and looked after by one licensed team. Book a site visit.",
    llmsSummary:
      "Smarthaus installs cameras, entry, audio and home automation for villas in Dubai, U.A.E. One licensed team installs the system, connects it and looks after it. Smarthaus is the home automation division of Maple Technologies, a SIRA-licensed security and technology company in Dubai.",
  },
};
