// The accessibility statement (Accessibility System §22): dated, with its
// method and its known gaps, never a blanket conformance badge.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { screen } from "@testing-library/react";
import AccessibilityStatement, { generateMetadata } from "../[lang]/accessibility/page";
import sitemap from "../sitemap";
import { LEGAL } from "../../../sanity/seed/legal";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { renderServer } from "../../__tests__/helpers/server";
import { NEW_TAB } from "../../lib/contact";

// The page's metadata is built from its document in Sanity; the seed stands in.
let metadata: Metadata;
beforeAll(async () => {
  metadata = await generateMetadata();
});

const ACCESSIBILITY_ASSESSED = LEGAL.accessibility.updated!;
const ACCESSIBILITY_SECTIONS = LEGAL.accessibility.sections;

jest.mock("next/navigation", () => ({ usePathname: () => "/accessibility" }));

const originals = { io: window.IntersectionObserver, mm: window.matchMedia };
beforeEach(async () => {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  window.IntersectionObserver = originals.io;
  window.matchMedia = originals.mm;
});

const text = () => document.body.textContent!.replace(/\s+/g, " ");

describe("/accessibility", () => {
  beforeEach(async () => {
    await renderServer(<AccessibilityStatement />);
  });

  it("has one h1", async () => {
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("states the target standard", async () => {
    expect(text()).toContain("WCAG) 2.2 at Level AA");
  });

  it("claims partial conformance, never full", async () => {
    expect(text()).toContain("Partially conformant.");
    expect(text()).not.toMatch(/\bfully (conformant|compliant)\b/i);
    expect(text()).not.toMatch(/\bis (AA )?compliant\b/i);
  });

  it("names each known limitation", async () => {
    for (const limitation of [
      "Screen readers.",
      "Keyboards on iPhone.",
      "Pages marked “Coming soon”",
      "Where you are on the site",
    ]) {
      expect(text()).toContain(limitation);
    }
  });

  it("claims no more than the site does (reassessed 2026-12-12)", async () => {
    // The process section became sheets on 2026-10-04 and no longer moves
    // sideways; the location is marked for screen readers only (2.4.8).
    expect(text()).not.toContain("moves sideways as you scroll");
    expect(text()).not.toContain("your location marked in the navigation");
    expect(text()).toContain("is met for screen readers only");
  });

  it("claims 400% zoom only while every page is checked at 320px in both languages", async () => {
    // e2e/reflow.spec.ts is the check; the statement may name it as done only
    // while that spec walks every route in English and in Arabic.
    expect(text()).not.toContain("not yet at 400% zoom");
    expect(text()).toContain("every page in both languages 320 pixels wide");
    const reflow = readFileSync(join(__dirname, "../../../e2e/reflow.spec.ts"), "utf8");
    expect(reflow).toMatch(/viewport: \{ width: 320,/);
    expect(reflow).toMatch(/for \(const locale of LOCALES\)/);
    expect(reflow).toMatch(/for \(const route of ROUTES\.map/);
  });

  it("says what was tested and what was not", async () => {
    expect(text()).toContain("an automated accessibility scan (axe) of every page");
    expect(text()).toContain(
      "Windows high-contrast mode, the page at 200% zoom, and every page in both languages 320 pixels wide",
    );
    expect(text()).toContain("It has not had an independent audit");
    expect(text()).toContain("We have not yet tested the site with VoiceOver, NVDA or TalkBack");
  });

  it("is dated, in the header and in the method section", async () => {
    expect(text()).toContain("Assessed 12 December 2026");
    expect(text()).toContain("Last assessed 12 December 2026.");
  });

  it("gives three ways to report a problem", async () => {
    expect(screen.getByRole("link", { name: "hello@smarthaus.ae" })).toHaveAttribute(
      "href",
      "mailto:hello@smarthaus.ae",
    );
    expect(screen.getByRole("link", { name: "+971 50 919 7968" })).toHaveAttribute(
      "href",
      "tel:+971509197968",
    );
    const whatsapp = screen.getByRole("link", { name: "message us on WhatsApp" + NEW_TAB });
    expect(whatsapp.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders a heading for every section, with the section's id", async () => {
    for (const section of ACCESSIBILITY_SECTIONS) {
      const heading = screen.getByRole("heading", { level: 2, name: section.title });
      expect(heading).toHaveAttribute("id", section.id);
    }
  });

  it("uses no em dash", async () => {
    expect(text()).not.toContain("—");
  });
});

describe("the statement's currency", () => {
  it("is a real calendar date", async () => {
    expect(new Date(`${ACCESSIBILITY_ASSESSED}T00:00:00Z`).toISOString().slice(0, 10)).toBe(
      ACCESSIBILITY_ASSESSED,
    );
  });

  it("was assessed within the last six months: re-assess and re-date it when this fails", async () => {
    const days = (Date.now() - Date.parse(`${ACCESSIBILITY_ASSESSED}T00:00:00Z`)) / 86_400_000;
    expect(days).toBeLessThan(183);
  });
});

describe("findability (WCAG 2.4.5 Multiple Ways)", () => {
  it("is linked from the footer's legal row", async () => {
    expect(SITE_SETTINGS.legalLinks).toContainEqual({
      href: "/accessibility",
      label: "Accessibility",
    });
  });

  it("is in the sitemap, as a finished page", async () => {
    expect((await sitemap()).map((entry) => entry.url)).toContain(
      "https://smarthaus.ae/accessibility",
    );
  });

  it("is indexable, with its own canonical", async () => {
    // Indexable in full: SEO System §2's large-preview line, not just "index".
    expect(metadata.robots).toEqual({
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    });
    expect(metadata.alternates).toMatchObject({ canonical: "/accessibility" });
    expect(metadata.openGraph).toMatchObject({ url: "/accessibility" });
  });
});
