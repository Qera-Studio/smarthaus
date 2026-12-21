// The two legal pages as rendered from their documents in Sanity (the seed
// stands in), so every published fact is asserted in the DOM a visitor and a
// crawler actually get. The wording's accuracy against the code is the build
// gate's (scripts/legal-accuracy.mjs).
import { screen, within } from "@testing-library/react";
import type { Metadata } from "next";
import PrivacyPolicy, { generateMetadata as privacyMeta } from "../[lang]/privacy/page";
import TermsAndConditions, { generateMetadata as termsMeta } from "../[lang]/terms/page";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { arabicFile } from "../../../sanity/seed/ar";
import { LEGAL } from "../../../sanity/seed/legal";
import { renderServer } from "../../__tests__/helpers/server";
import { INDEXABLE_ROBOTS } from "../../lib/metadata";

let privacyMetadata: Metadata;
let termsMetadata: Metadata;
beforeAll(async () => {
  [privacyMetadata, termsMetadata] = await Promise.all([privacyMeta(), termsMeta()]);
});

const PRIVACY_POLICY_VERSION = LEGAL.privacy.version!;
const TERMS_VERSION = LEGAL.terms.version!;

const { email: EMAIL, phoneDisplay: PHONE_DISPLAY } = SITE_SETTINGS.contact;
const ADDRESS = SITE_SETTINGS.contact.addressLines.join(" ");

jest.mock("next/navigation", () => ({ usePathname: () => "/privacy" }));

const originals = {
  io: window.IntersectionObserver,
  ro: window.ResizeObserver,
  matchMedia: window.matchMedia,
};

beforeEach(async () => {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  window.IntersectionObserver = originals.io;
  window.ResizeObserver = originals.ro;
  window.matchMedia = originals.matchMedia;
});

/** The value cell beside a row header, wherever the table renders it. */
function valuesFor(label: string): string[] {
  return screen
    .getAllByRole("rowheader", { name: label })
    .map((header) => header.closest("tr")!.textContent!.replace(header.textContent!, "").trim());
}

/**
 * Shivanshu, 2026-12-20: "keep the trade licence there and remove the SIRA
 * number". The register number beside it is its own, never the licence's (177).
 */
function expectCompanyNumbers() {
  expect(valuesFor("Trade licence number")).toEqual(["897839"]);
  expect(valuesFor("Commercial Register Number")).toEqual(["1505109"]);
  expect(screen.queryByRole("rowheader", { name: /SIRA/ })).toBeNull();
  expect(document.body).not.toHaveTextContent(/SSP\s*\d/);
}

// The page shows the version and the date; the changelog, which it does not
// show, says what changed on it. A launch that slips a day moves both (2026-12-21).
it.each([
  ["privacy", LEGAL.privacy],
  ["terms", LEGAL.terms],
])("dates %s, and numbers it, as its newest changelog entry", (_, doc) => {
  const [newest] = doc.changelog!;
  expect({ version: doc.version, date: doc.updated }).toEqual({
    version: newest!.version,
    date: newest!.date,
  });
});

describe("/privacy", () => {
  beforeEach(async () => {
    await renderServer(<PrivacyPolicy />);
  });

  it("renders one h1", async () => {
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("prints the shared policy version", async () => {
    expect(document.body).toHaveTextContent(PRIVACY_POLICY_VERSION);
    expect(PRIVACY_POLICY_VERSION).toBe("1.4.1");
  });

  it("gives the trade licence and register numbers and not the SIRA one", expectCompanyNumbers);

  it("states the registered address from the one shared source", async () => {
    expect(valuesFor("Registered address")).toEqual([ADDRESS]);
    expect(valuesFor("Post")).toEqual([ADDRESS]);
  });

  it("states the contact email and phone from the shared source", async () => {
    expect(valuesFor("Privacy contact")).toEqual([EMAIL]);
    expect(valuesFor("General contact")).toEqual([EMAIL]);
    expect(valuesFor("Privacy and data protection")).toEqual([EMAIL]);
    expect(valuesFor("General enquiries")).toEqual([EMAIL]);
    expect(valuesFor("Phone")).toEqual([PHONE_DISPLAY, PHONE_DISPLAY]);
  });

  it("tells a visitor to exercise a right, and to complain first, at the shared email", async () => {
    const text = document.body.textContent!;
    expect(text).toContain(`email ${EMAIL} and tell us what you`);
    expect(text).toContain(`Contact ${EMAIL}, and we will`);
  });

  it("lists Resend among the providers processing information now", async () => {
    const current = screen.getByRole("table", { name: /currently processing/i });
    const row = within(current).getByRole("rowheader", { name: "Resend" }).closest("tr")!;
    expect(row).toHaveTextContent("Delivers each enquiry you send to our mailbox");
    expect(row).toHaveTextContent("Everything you submit in an enquiry form");
  });

  it("no longer lists Resend as planned", async () => {
    const planned = screen.getByRole("table", { name: /planned but not yet/i });
    expect(within(planned).queryByRole("rowheader", { name: "Resend" })).toBeNull();
    expect(
      within(planned).getByRole("rowheader", { name: "Cloudflare Turnstile" }),
    ).toBeInTheDocument();
  });

  it("lists Sanity as processing now, seeing nothing about the visitor", async () => {
    const current = screen.getByRole("table", { name: /currently processing/i });
    const row = within(current).getByRole("rowheader", { name: "Sanity" }).closest("tr")!;
    expect(row).toHaveTextContent("Stores and manages the website’s content");
    expect(row).toHaveTextContent("Nothing about you.");
    const planned = screen.getByRole("table", { name: /planned but not yet/i });
    expect(within(planned).queryByRole("rowheader", { name: "Sanity" })).toBeNull();
  });

  it("says the two essential cookies are the cookie choice and cf_clearance, and nothing about spam", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "There are two. The first remembers your cookie choice and is always active.",
    );
    expect(text).toContain("The second, cf_clearance");
    expect(text).not.toMatch(/reject spam/i);
  });

  // The forms mark what can be left empty since 2026-12-20 (checklist 163).
  it("says which fields can be left blank, the way the forms mark them", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "We ask for what we need to answer you and, for a site visit, to find the property and prepare. You can leave the fields marked optional blank",
    );
    expect(text).not.toContain("marked required");
  });

  it("describes the phone number as required by every form but the site visit's, and not asked for by the homepage's email field", async () => {
    const row = screen.getByRole("rowheader", { name: "Phone number" }).closest("tr")!;
    expect(row).toHaveTextContent(
      "Every enquiry form requires it except the site visit form, where a phone number or an email address is enough",
    );
    expect(row).toHaveTextContent("email field at the top of the homepage does not ask for it");
    expect(row).not.toHaveTextContent("where you provide it");
  });

  // No form has a tick box since 2026-12-20 (checklist 172), so the policy may
  // not say an enquiry rests on consent.
  it("rests every enquiry field on the visitor's own request, and none on consent", async () => {
    const table = screen.getByRole("table", { name: /collected through enquiry forms/i });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(9);
    for (const row of rows) {
      expect(row).toHaveTextContent("Steps toward a contract, taken at your request");
      expect(row).not.toHaveTextContent(/consent/i);
    }
  });

  // The site visit form (checklist 40) asks for more than the two before it.
  it("names everything the site visit form asks for, and why", async () => {
    expect(document.body).toHaveTextContent(
      "When you submit an enquiry form on this site, the site visit form included, we collect what that form asks for:",
    );
    expect(
      valuesFor(
        "Where the property is, for a site visit: the emirate, the community or area, the street or building and the home number",
      )[0],
    ).toContain("To scope the site visit, and to find the property when we visit");
    expect(valuesFor("Your company, if you give one")[0]).toContain("who we are visiting");
    expect(
      valuesFor(
        "The type of property, the stage it is at, and whether you want a wired or a wireless system",
      )[0],
    ).toContain("To prepare for the site visit");
    expect(valuesFor("The date and time of day you would like a site visit")[0]).toContain(
      "To arrange the visit with you",
    );
  });

  // The contact form stopped asking for the community (row 219, 2026-12-21), so
  // where the property is belongs to the site visit alone, in both languages.
  it("asks where the property is for a site visit only, and no longer to say whether we serve the area", async () => {
    expect(document.body).not.toHaveTextContent(/whether we serve your area/i);
    const arabic = arabicFile("legal-privacy");
    const row = "sections[2].body[3].rows[3]";
    expect(arabic[`${row}.cells[0]`]).toBe(
      "مكان العقار، عند طلب زيارة المعاينة: الإمارة، والمجمّع السكني أو المنطقة، والشارع أو المبنى، ورقم الوحدة السكنية",
    );
    expect(arabic[`${row}.cells[1]`]).toBe(
      "لتحديد نطاق زيارة المعاينة، وللوصول إلى العقار عند الزيارة",
    );
    expect(Object.values(arabic).join("\n")).not.toContain("نقدم خدماتنا في منطقتك");
  });

  // lead-events.ts sends both tools that a form was sent or a link pressed.
  it("says both analytics tools count actions, and never what was typed", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "It also counts actions, such as sending a form, how far someone got in the site visit form, or pressing a WhatsApp link, and never what you typed.",
    );
    expect(text).toContain("It also counts the same actions, and never what you typed.");
    for (const tool of ["Google (Analytics 4)", "Microsoft (Clarity)"])
      expect(valuesFor(tool)[0]).toContain("actions such as sending a form");
  });

  // deliver() in contact/actions.ts puts all three in every lead's email.
  it("says what is recorded with each form beside the answers", async () => {
    expect(document.body).toHaveTextContent(
      "With each form we also record the language of the page, the time you sent it and the version of this policy.",
    );
  });

  // The line under every form says "to answer your enquiry and nothing else".
  it("sends marketing only to someone who asks, and never because of an enquiry", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("We only send you marketing about Smarthaus if you ask us to.");
    expect(text).toContain("Sending an enquiry is not asking.");
    expect(text).not.toContain("relevant follow-up");
    expect(text).not.toContain("because you contacted us");
  });

  it("is in search, in effect, with no placeholder left", async () => {
    expect(privacyMetadata.robots).toEqual(INDEXABLE_ROBOTS);
    expect(document.body).toHaveTextContent(/Effective \d/);
    expect(document.querySelector("mark[data-placeholder]")).toBeNull();
  });

  it("names the company Smarthaus trades under, as Shivanshu confirmed on 2026-12-12", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "Smarthaus is a trading name of Maple Technologies Security Systems LLC, the company named above.",
    );
    expect(text).toContain("colleagues at Maple Technologies Security Systems LLC where they");
    expect(text).not.toContain("parent company name");
  });

  it("states the confirmed retention periods and the rights window", async () => {
    expect(valuesFor("Enquiries that do not become projects")[0]).toContain(
      "24 months from last contact",
    );
    expect(valuesFor("Enquiries that become projects")[0]).toContain("7 years after completion");
    expect(document.body).toHaveTextContent("respond within 30 days of receiving it");
  });

  // Cloudflare keeps two logs: Workers Logs for 7 days at most, and the zone's
  // Security Analytics and Security Events samples for up to 31 (its docs, read
  // 2026-12-19). One figure for both would be wrong (1.2.1, checklist 69).
  it("gives each of the host's two logs its own period", () => {
    expect(valuesFor("Server logs")[0]).toContain(
      "7 days for the log of page requests; up to 31 days for the sample of requests our hosting provider keeps for security",
    );
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "the log of page requests for 7 days, and the sample of requests it keeps for security for up to 31 days (section 6)",
    );
    expect(text).not.toContain("retention schedule");
  });

  // No provider's agreement names the PDPL, and the UAE has published no list
  // of adequate countries, so the policy may claim neither (checklist 69).
  it("claims no transfer route the providers' terms do not give", () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("none of them names the UAE’s own data protection law");
    expect(text).not.toMatch(/adequate level of protection|contractual safeguards|routes the law/);
  });

  // The chat ships switched off, so a plain "in use" would say too much, and
  // moving the three to "planned" would fail the gate the day it goes on
  // (Shivanshu, 2026-12-19, checklist 96).
  it.each(["Meta (WhatsApp Business Platform)", "Upstash", "Anthropic (Claude)"])(
    "says %s is used only while the chat box is switched on",
    (name) => {
      expect(valuesFor(name)[0]).toMatch(/^Only while the chat box is switched on: [a-z]/);
    },
  );

  // 2.1.0 moves the site to Cloudflare (Shivanshu, 2026-12-13): policy 1.2.0.
  it("names Cloudflare as the host, where it answers and where it keeps its logs", async () => {
    expect(valuesFor("Cloudflare, Inc.")[0]).toContain(
      "Hosts and serves this website, from the data centre in its network nearest you",
    );
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "by Cloudflare, our hosting provider, a company in the United States, which answers each visit from its data centre nearest you and keeps its server logs in its main data centres outside the UAE;",
    );
    expect(text).toContain("Cloudflare what it learns from traffic to keep its network secure");
  });

  it("names Vercel nowhere, nor its analytics, which left with it", async () => {
    expect(document.body).not.toHaveTextContent(/Vercel|Speed Insights/);
  });
});

describe("/terms", () => {
  beforeEach(async () => {
    await renderServer(<TermsAndConditions />);
  });

  it("renders one h1", async () => {
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("prints the shared terms version", async () => {
    expect(document.body).toHaveTextContent(TERMS_VERSION);
  });

  it("gives the trade licence and register numbers and not the SIRA one", expectCompanyNumbers);

  it("states the registered and postal address from the shared source", async () => {
    expect(valuesFor("Registered address")).toEqual([ADDRESS]);
    expect(valuesFor("Post")).toEqual([ADDRESS]);
  });

  it("states the email and phone from the shared source", async () => {
    expect(valuesFor("Contact")).toEqual([EMAIL]);
    expect(valuesFor("Email")).toEqual([EMAIL]);
    expect(valuesFor("Phone")).toEqual([PHONE_DISPLAY, PHONE_DISPLAY]);
  });

  it("is in search, in effect, with no placeholder left", async () => {
    expect(termsMetadata.robots).toEqual(INDEXABLE_ROBOTS);
    expect(TERMS_VERSION).toBe("1.1.0");
    expect(document.querySelector("mark[data-placeholder]")).toBeNull();
  });

  it("states the confirmed liability cap and forum", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("it is limited to AED 1,000.");
    expect(text).toContain("The courts of the Emirate of Dubai have jurisdiction");
  });

  // The site says every enquiry gets a reply within 6 hours (Shivanshu,
  // 2026-12-21), so no section may take that back. The changelog says what went.
  it("neither denies nor sets a reply time, in either language", () => {
    const arabic = Object.entries(arabicFile("legal-terms")).filter(([key]) =>
      key.startsWith("sections["),
    );
    const english = JSON.stringify(LEGAL.terms.sections);
    expect(english).toContain(
      "We aim to respond to every genuine enquiry. We may decline an enquiry",
    );
    expect(english).not.toMatch(/response time|reply time|\bhours?\b/i);
    expect(JSON.stringify(arabic)).toContain("نسعى إلى الرد على كل استفسار جاد. ويجوز لنا رفض");
    expect(JSON.stringify(arabic)).not.toMatch(/مدة الرد|وقت الرد|ساع(?:ة|ات)/);
  });
});
