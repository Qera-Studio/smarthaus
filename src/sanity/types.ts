// The render shape of each document: what src/sanity/localize.ts hands the
// pages, and what the seed in sanity/seed/ is written as. The Studio schema in
// src/sanity/schema/ describes the stored shape; seed.test.ts holds them equal.
import type { Weekday } from "../lib/hours";
import type { Picture } from "./localize";

export type { Picture };

export type Link = { label: string; href: string };

export type SocialPlatform =
  "whatsapp" | "instagram" | "facebook" | "x" | "linkedin" | "tiktok" | "snapchat";

export type SiteSettings = {
  contact: {
    phoneE164: string;
    phoneDisplay: string;
    whatsapp: string;
    email: string;
    addressLines: string[];
    mapsUrl: string;
    locality: string;
    /** Days by their English name, times as 24-hour HH:MM. */
    hours: { days: Weekday[]; opens: string; closes: string };
  };
  identity: {
    legalName: string;
    tradingAs: string;
    licensingAuthority: string;
  };
  announcement: { call: string; mail: string; whatsapp: string };
  footer: {
    tagline: string;
    parent: string;
    parentHref: string;
    newsletterTitle: string;
    newsletterSubtitle: string;
    newsletterPlaceholder: string;
    newsletterSubmit: string;
    newsletterNote: string;
    contactTitle: string;
    pagesTitle: string;
    installTitle: string;
    askTitle: string;
    askQuestion: string;
    copyright: string;
    credit: string;
    creditHref: string;
  };
  pageLinks: Link[];
  legalLinks: Link[];
  socials: { id: SocialPlatform; label: string; href: string; pending?: boolean }[];
  seo: { defaultTitle: string; defaultDescription: string; llmsSummary: string };
  solutionsMenu: SolutionsMenu;
};

/** A page's search and sharing metadata; the path is the route's own. */
export type Seo = { title: string; absolute?: boolean; description: string; index?: boolean };

export type FormField = { label: string; placeholder: string };

/** The enquiry form's labels, on /contact. */
export type ContactFormCopy = {
  name: FormField;
  email: FormField;
  phone: FormField;
  interest: { label: string };
  message: FormField;
  submit: string;
  sending: string;
  /** WhatsApp messages the form pre-fills, after a failure and after a send. */
  failedMessage: string;
  sentMessage: string;
};

export type ContactPage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  title: string;
  standfirst: string;
  formHeading: string;
  channelsHeading: string;
  channels: { phone: string; email: string; whatsapp: string; whatsappMessage: string };
  locationHeading: string;
  locationPhoto: Picture;
  directions: string;
  faqHeading: string;
  faqs: { question: string; answer: string }[];
  form: ContactFormCopy;
};

/** One of the site-visit form's four steps. */
export type VisitStep = {
  /** Its name, read out on its Edit link: "About you". The address's is its label in the list too. */
  name: string;
  /** The step's own heading: "First, how do we reach you?" */
  heading: string;
  /** The short line opposite "Step 1 of 4". */
  hint: string;
};

/**
 * /visit. The name, email and phone fields are the contact page's, so one
 * label is one label on every form.
 */
export type VisitPage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  title: string;
  standfirst: string;
  steps: { about: VisitStep; address: VisitStep; property: VisitStep; visit: VisitStep };
  fields: {
    company: FormField;
    emirate: { label: string };
    community: FormField;
    unit: FormField;
    street: FormField;
    propertyType: { label: string };
    stage: { label: string };
    automation: { label: string };
    date: { label: string };
    time: { label: string };
  };
  /** Under the times: the day is asked for, and a person confirms it. */
  confirmNote: string;
  /** What the details are for, up to the link the consent document words. */
  privacyLead: string;
  submit: string;
  sending: string;
  /** The WhatsApp message pre-filled after a failed send. */
  failedMessage: string;
  /** The six sheets under the form, "How a job runs". */
  process: { heading: string; stepLabel: string; pages: ProcessPage[] };
};

export type HeroCard = {
  id: string;
  title: string;
  line: string;
  cta: string;
  /**
   * Its solution's page. Without one the card shows no button, as
   * production's cards have none until the merge (2.1.0).
   */
  href?: string;
  image: Picture;
};

export type HardwareItem = {
  id: string;
  title: string;
  description: string;
  cta: string;
  /** Its solution's page; no button without one, as HeroCard. */
  href?: string;
  image: Picture;
};

/**
 * The six grids a Process sheet can take. Each is a set of CSS grid areas in
 * Process.module.scss, so editors pick one rather than drawing their own.
 */
export type ProcessLayout =
  "intro" | "portraitLead" | "wideRight" | "bannerSplit" | "stacked" | "offsetPair";

export type ProcessPage = {
  /** Stable key and scroll anchor. */
  id: string;
  /** "01" to "05". Absent on the intro, which is not a step. */
  step?: string;
  title: string;
  /** One entry per paragraph. */
  body: string[];
  /** Rendered as written, brackets included. */
  duration: string;
  layout: ProcessLayout;
  images: Picture[];
};

export type Stat = { value: string; label: string };

export type CarePackage = { name: string; description: string; tone: "light" | "dark" };

export type HomePage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  hero: {
    title: string;
    lede: string;
    visitCta: string;
    whatsappCta: string;
    whatsappMessage: string;
    /** The proof line under the copy. The first carries the star. */
    proof: string[];
    stripLabel: string;
    cards: HeroCard[];
  };
  hardware: { heading: string; lead: string; items: HardwareItem[] };
  stats: { heading: string; statement: string; items: Stat[] };
  /** The standards section under the figures; its logos are code's (Connectivity/protocols.ts). */
  connectivity: { heading: string; lead: string };
  /** Visit, install, maintain: exactly PROCESS_CARD_COUNT steps, in that order. */
  processCards: { heading: string; subtext: string; steps: { title: string; text: string }[] };
  /** Six cards under the hardware; the `title` beside a figure is read, not shown. */
  bento: {
    heading: string;
    lead: string;
    privacy: { title: string; text: string };
    team: { figure: string; word: string; title: string; text: string };
    response: { figure: string; title: string; text: string };
    licence: { title: string; text: string };
    lockIn: { title: string };
    demo: { cta: string; title: string; text: string };
  };
  care: { heading: string; lead: string; packagesHeading: string; packages: CarePackage[] };
  pricing: { heading: string; standfirst: string; compareCta: string };
  enquiry: { title: string; standfirst: string };
  /** Over the three newest articles, under the contact card. */
  articlesHeading: string;
};

export type SolutionsMenu = {
  items: { id: string; label: string; image: Picture }[];
};

export type FaqEntry = {
  /** Scroll anchor. Stable: these appear in shared URLs. */
  id: string;
  question: string;
  /** One entry per paragraph. A {BRACED} value is an unconfirmed fact. */
  answer: string[];
  /**
   * Set while the answer holds a fact still to be confirmed: the note shows
   * under the answer as a placeholder marker and the page stays out of search.
   */
  pending?: string;
  /** /faq only: one of the questions its FAQPage data carries. */
  structured?: boolean;
};

export type FaqCategory = {
  /** Scroll anchor and ToC target. */
  id: string;
  title: string;
  /** Optional shorter label for the ToC rail. Falls back to `title`. */
  short?: string;
  entries: FaqEntry[];
};

export type ClosingCta = { heading: string; body: string; cta: string; secondary?: string };

export type FaqPage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  title: string;
  standfirst: string;
  /** "If your question isn't here, [ask it directly]. We'd rather..." */
  intro: { before: string; link: string; after: string };
  categories: FaqCategory[];
  closing: ClosingCta;
};

export type PricingTier = {
  /** Stable key, and the anchor the comparison uses. */
  id: string;
  name: string;
  /** The deck's line under the name: "Smart essentials". */
  tagline: string;
  /** The home the package is sized for. */
  description: string;
  /** The starting price in AED, a whole number (the package deck, 2026-11-19). */
  price: number;
  includes: string[];
  /** The card's ground. */
  tone: "sand" | "image" | "dark";
};

/** A tick, a rule, or the level at which the tier has the feature. */
export type Cell = { included: boolean; note?: string };

export type ComparisonSection = {
  id: string;
  title: string;
  rows: { id: string; feature: string; description: string; values: Cell[] }[];
};

export type PricingPage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  title: string;
  standfirst: string;
  tierCta: string;
  /** After the package's name: "Starter includes:". */
  includes: string;
  /** Before each price: "Starting from". */
  priceLabel: string;
  tiers: PricingTier[];
  /** Three, upright, between the packages and the comparison. */
  pictures: Picture[];
  compareHeading: string;
  comparison: ComparisonSection[];
  notesHeading: string;
  notes: string[];
  faqHeading: string;
  faqs: FaqEntry[];
  closing: ClosingCta;
};

export type Statement = { lead: string; body: string };

export type AboutPage = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  /**
   * The opening: its lead is the page's h1, its body the line under it, then
   * its picture. The Studio requires the picture; a dataset that has not been
   * given it yet opens on the words alone.
   */
  opening: Statement & { image?: Picture };
  approachHeading: string;
  approach: { title: string; body: string; icon: string }[];
  missionImage: Picture;
  missionHeading: string;
  mission: Statement;
  visionHeading: string;
  vision: Statement;
  valuesHeading: string;
  values: { title: string; body: string }[];
  faqHeading: string;
  faqs: FaqEntry[];
};

export type ComingSoonPage = { seo: Seo; blurb: string; updatedAt?: string };

/** Rich text, as Sanity stores it: Portable Text, keys and all. */
export type ContactField = "email" | "phone" | "whatsapp" | "address";

export type PtSpan = { _type: "span"; _key: string; text: string; marks?: string[] };

export type PtInline =
  | { _type: "contactValue"; _key: string; field: ContactField; label?: string; message?: string }
  | { _type: "updatedDate"; _key: string; show?: boolean }
  | { _type: "anchor"; _key: string; id: string };

export type PtBlock = {
  _type: "block";
  _key: string;
  style?: string;
  listItem?: "bullet" | "number";
  level?: number;
  markDefs?: { _type: "link"; _key: string; href: string }[];
  children: (PtSpan | PtInline)[];
};

export type PtTable = {
  _type: "legalTable";
  _key: string;
  caption: string;
  /** Which processors table the build checks this against, if any. */
  role?: "processorsActive" | "processorsPlanned";
  columns: string[];
  rows: { _key: string; cells: string[] }[];
};

export type PtDefTable = {
  _type: "defTable";
  _key: string;
  caption: string;
  rows: { _key: string; label: string; value?: string; contact?: ContactField }[];
};

export type PtNode = PtBlock | PtTable | PtDefTable;

export type LegalDocument = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  seo: Seo;
  title: string;
  standfirst: string;
  status: "draft" | "effective";
  version?: string;
  /** "Draft, not yet effective", or the word before the date: "Assessed". */
  updatedLabel: string;
  /** ISO date. */
  updated?: string;
  intro?: PtNode[];
  sections: { id: string; title: string; short?: string; body: PtNode[] }[];
  changelog: { version: string; date: string; note: string }[];
};

export type ConsentCopy = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  /** The /cookie-preferences page's metadata. */
  seo: Seo;
  pageTitle: string;
  banner: {
    heading: string;
    body: string;
    accept: string;
    decline: string;
    customise: string;
    link: string;
    linkHref: string;
  };
  prefs: {
    heading: string;
    intro: string;
    essential: { label: string; state: string; body: string };
    analytics: { label: string; body: string; clarity: string; retention: string };
    save: string;
    back: string;
    withdraw: string;
  };
  state: { on: string; off: string; expired: string; changed: string };
  form: {
    /** What the details are for, above the contact form's button. */
    required: { helperLead: string; helperLinkText: string; helperHref: string };
  };
};

/** An article's text: Portable Text blocks, and pictures between them. */
export type ArticleBlock = {
  _type: "block";
  _key: string;
  style?: "normal" | "h2" | "h3" | "blockquote" | "callout";
  listItem?: "bullet" | "number";
  level?: number;
  markDefs?: { _type: "link"; _key: string; href: string }[];
  children: PtSpan[];
};

export type ArticleImage = {
  _type: "articleImage";
  _key: string;
  image: Picture;
  caption?: string;
};

export type ArticleNode = ArticleBlock | ArticleImage;

export type Post = {
  /** When the document was last published, from Sanity. */
  updatedAt?: string;
  title: string;
  /** The article's address under /blog/. */
  slug: string;
  author: string;
  /** The publication date, ISO: 2026-11-12. */
  date: string;
  /** From BLOG_TAGS (schema/blog.ts). The first shows on the card. */
  tags: string[];
  excerpt: string;
  image: Picture;
  body: ArticleNode[];
  seo: Seo;
};

export type BlogPage = { updatedAt?: string; seo: Seo; heading: string };

/** One solution's page (schema/solution.ts). Its picture is its menu item's. */
/** One of a solution page's pairs: what happens when the two work together. */
export type WorksWithPair = {
  /** The other solution's id, from SOLUTION_IDS. */
  with: string;
  title: string;
  trigger: string;
  action: string;
  body: string;
};

export type SolutionPage = {
  updatedAt?: string;
  seo: Seo;
  title: string;
  lede: string;
  worksWith: {
    heading: string;
    subtext: string;
    /** One to MAX_PAIRS, top to bottom. */
    pairs: WorksWithPair[];
  };
  features: {
    heading: string;
    standfirst: string;
    /** Names from SOLUTION_ICONS. Exactly FEATURE_COUNT of them. */
    items: { icon: string; title: string; text: string }[];
    image: Picture;
    /** Shown in turn with the first. Without it the first stands alone. */
    secondImage?: Picture;
    ctaText: string;
    ctaLabel: string;
  };
  faqHeading: string;
  faqs: FaqEntry[];
  enquiry: { title: string; standfirst: string };
  articlesHeading: string;
  /** From BLOG_TAGS: the articles carrying it come first. */
  articlesTag: string;
};
