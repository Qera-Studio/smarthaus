/**
 * @jest-environment node
 */
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { ui } from "../../content/ui";
import { NAV_LINKS } from "../nav-links";

// The footer's lists are content now (siteSettings in Sanity). These hold the
// seed, which is what the ci dataset and the first publication carry.
const { legalLinks: LEGAL_LINKS, pageLinks: PAGE_LINKS } = SITE_SETTINGS;

// Shivanshu, 2026-12-12: the coming-soon pages are out of every menu, and the
// Sitemap link (raw XML) is out of the footer.
describe("the footer's lists", () => {
  it("send no one to a coming-soon page", () => {
    for (const link of [...PAGE_LINKS, ...LEGAL_LINKS]) {
      expect(["/solutions", "/designers", "/developers"]).not.toContain(link.href);
    }
  });

  // Shivanshu, 2026-12-21: "Contact" always goes to /contact and "Book a site
  // visit" always to /visit, the one straight under the other.
  it("send Contact to /contact and, straight under it, the visit to /visit", () => {
    const at = PAGE_LINKS.findIndex((link) => link.label === "Contact");
    expect(PAGE_LINKS.slice(at, at + 2)).toEqual([
      { href: "/contact", label: "Contact" },
      { href: "/visit", label: "Book a site visit" },
    ]);
  });

  it("link only to pages, not to the sitemap's XML", () => {
    for (const link of LEGAL_LINKS) expect(link.href).not.toMatch(/\.[a-z]+$/);
  });
});

describe("the primary nav", () => {
  // Contact last, a link like the others; the button beside it is the visit's.
  it("is Solutions, Packages, About and Contact, each named in both languages", () => {
    expect(NAV_LINKS.map((link) => link.href)).toEqual([
      "/solutions",
      "/packages",
      "/about",
      "/contact",
    ]);
    for (const { href, label } of NAV_LINKS) {
      expect(ui("en").navLinks[href]).toBe(label);
      expect(ui("ar").navLinks[href]).toMatch(/^[\u0600-\u06ff ]+$/);
    }
  });
});

describe("every link list", () => {
  const lists = { NAV_LINKS, PAGE_LINKS, LEGAL_LINKS };

  it.each(Object.entries(lists))("%s has unique labels and hrefs", (_, links) => {
    for (const key of ["label", "href"] as const) {
      const values = links.map((link) => link[key]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it.each(Object.entries(lists))("%s holds only site-relative hrefs", (_, links) => {
    for (const link of links) expect(link.href).toMatch(/^\/(?!\/)/);
  });
});
