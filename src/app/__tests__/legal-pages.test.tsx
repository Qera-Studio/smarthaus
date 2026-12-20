// The two legal pages as rendered from their documents in Sanity (the seed
// stands in), so every published fact is asserted in the DOM a visitor and a
// crawler actually get. The wording's accuracy against the code is the build
// gate's (scripts/legal-accuracy.mjs).
import { screen, within } from "@testing-library/react";
import type { Metadata } from "next";
import PrivacyPolicy, { generateMetadata as privacyMeta } from "../[lang]/privacy/page";
import TermsAndConditions, { generateMetadata as termsMeta } from "../[lang]/terms/page";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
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

/** Shivanshu, 2026-12-20: "keep the trade licence there and remove the SIRA number". */
function expectTradeLicenceAlone() {
  expect(valuesFor("Trade licence number")).toEqual(["897839"]);
  expect(screen.queryByRole("rowheader", { name: /SIRA/ })).toBeNull();
  expect(document.body).not.toHaveTextContent(/SSP\s*\d/);
}

describe("/privacy", () => {
  beforeEach(async () => {
    await renderServer(<PrivacyPolicy />);
  });

  it("renders one h1", async () => {
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("prints the shared policy version", async () => {
    expect(document.body).toHaveTextContent(PRIVACY_POLICY_VERSION);
    expect(PRIVACY_POLICY_VERSION).toBe("1.3.1");
  });

  it("gives the trade licence number and not the SIRA one", expectTradeLicenceAlone);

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
    expect(text).toContain("You can leave the fields marked optional blank");
    expect(text).not.toContain("marked required");
  });

  it("describes the phone number as required by both forms, and not by the homepage's email field", async () => {
    const row = screen.getByRole("rowheader", { name: "Phone number" }).closest("tr")!;
    expect(row).toHaveTextContent("Both enquiry forms require it");
    expect(row).toHaveTextContent("email field at the top of the homepage does not ask for it");
    expect(row).not.toHaveTextContent("where you provide it");
  });

  // No form has a tick box since 2026-12-20 (checklist 172), so the policy may
  // not say an enquiry rests on consent.
  it("rests every enquiry field on the visitor's own request, and none on consent", async () => {
    const table = screen.getByRole("table", { name: /collected through enquiry forms/i });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row).toHaveTextContent("Steps toward a contract, taken at your request");
      expect(row).not.toHaveTextContent(/consent/i);
    }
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

  it("gives the trade licence number and not the SIRA one", expectTradeLicenceAlone);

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
    expect(TERMS_VERSION).toBe("1.0.1");
    expect(document.querySelector("mark[data-placeholder]")).toBeNull();
  });

  it("states the confirmed liability cap and forum", async () => {
    const text = document.body.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("it is limited to AED 1,000.");
    expect(text).toContain("The courts of the Emirate of Dubai have jurisdiction");
  });
});
