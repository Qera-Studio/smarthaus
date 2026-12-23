import { existsSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { JsonLd, jsonLdBytes, serializeJsonLd } from "../JsonLd";
import {
  FAQ_DATA_BUDGET,
  SOLUTION_FAQ_BUDGET,
  withinBudget,
  type FaqText,
} from "../../../lib/faq-data";
import { claimProblem } from "../../../sanity/claims";
import type { Seo } from "../../../sanity/types";
import {
  BUSINESS_DESCRIPTION,
  pageGraph,
  priceRange,
  siteGraph,
  SITE_URL,
  streetAddress,
} from "../schema";
import { seedDoc } from "../../../../sanity/seed";
import { PRICING_PAGE } from "../../../../sanity/seed/pricing-page";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../../../../sanity/seed/solutions";

const { email: EMAIL, phoneE164: PHONE_E164 } = SITE_SETTINGS.contact;
const ADDRESS = SITE_SETTINGS.contact.addressLines.join(" ");
const STREET_ADDRESS = streetAddress(SITE_SETTINGS.contact.addressLines);
const EDITED = "2026-11-11T09:00:00Z";
const TIERS = PRICING_PAGE.tiers;

type Node = Record<string, unknown>;
const nodes = (graph: { "@graph": Node[] }) => graph["@graph"];
const byType = (graph: { "@graph": Node[] }, type: string) =>
  nodes(graph).find((node) => node["@type"] === type)!;
const publicFile = (url: string) => join(__dirname, "../../../../public", new URL(url).pathname);

const contact = {
  path: "/contact",
  title: "Book a site visit in Dubai | Smarthaus",
  absolute: true,
  description: "x".repeat(140),
  index: true,
};

describe("siteGraph", () => {
  const graph = siteGraph(SITE_SETTINGS, TIERS);
  const business = byType(graph, "LocalBusiness");
  const website = byType(
    pageGraph({ ...contact, path: "/", title: "Smarthaus | Home" }),
    "WebSite",
  );

  it("is one business node, not duplicate Organization types, and leaves the website to the homepage", () => {
    expect(graph["@context"]).toBe("https://schema.org");
    expect(nodes(graph).map((node) => node["@type"])).toEqual(["LocalBusiness"]);
  });

  it.each(["en", "ar"] as const)(
    "describes the business in the page's language, in words the claims audit passes, in %s",
    (locale) => {
      const node = byType(siteGraph(SITE_SETTINGS, TIERS, locale), "LocalBusiness");
      expect(node.description).toBe(BUSINESS_DESCRIPTION[locale]);
      expect(claimProblem(BUSINESS_DESCRIPTION[locale])).toBeNull();
    },
  );

  it("gives both persistent @ids on the canonical host, and links them", () => {
    expect(business["@id"]).toBe(`${SITE_URL}/#organization`);
    expect(website["@id"]).toBe(`${SITE_URL}/#website`);
    expect(website.publisher).toEqual({ "@id": business["@id"] });
  });

  it("publishes the same phone, email and address the site prints", () => {
    expect(business.telephone).toBe(PHONE_E164);
    expect(business.email).toBe(EMAIL);
    expect(ADDRESS).toContain(STREET_ADDRESS);
    expect(business.address).toMatchObject({
      streetAddress: STREET_ADDRESS,
      addressLocality: "Dubai",
      addressCountry: "AE",
    });
    expect(business.contactPoint).toMatchObject({ telephone: PHONE_E164, email: EMAIL });
  });

  it("serves the whole country from an office in Dubai (Shivanshu, 2026-12-20)", () => {
    expect(business.areaServed).toEqual({ "@type": "Country", name: "United Arab Emirates" });
    expect(business.address).toHaveProperty("addressLocality", "Dubai");
  });

  it("names Maple Technologies as its parent, as the footer does, with the footer's link", () => {
    expect(business.parentOrganization).toEqual({
      "@type": "Organization",
      name: "Maple Technologies Security Systems LLC",
      url: "https://www.mapletech.ae",
    });
    // A fact the page shows, in both languages: the footer's "Brand by".
    for (const locale of ["en", "ar"]) {
      const { footer, identity } = seedDoc("siteSettings", locale) as typeof SITE_SETTINGS;
      expect(footer.parent).toContain(identity.legalName);
      expect(footer.parentHref).toBe("https://www.mapletech.ae");
    }
  });

  it("takes the street from every address line but the city, without its trailing comma", () => {
    expect(STREET_ADDRESS).toBe(
      "The Iridium, 2nd Floor, Office 225, Umm Suqeim St, Al Barsha First",
    );
    expect(streetAddress(["One St,", "Dubai"])).toBe("One St");
  });

  it("takes the Arabic address's trailing comma (،) off too, as the English one's", () => {
    const { contact } = seedDoc("siteSettings", "ar") as typeof SITE_SETTINGS;
    expect(streetAddress(contact.addressLines)).toBe(
      "مبنى ذا إيريديوم، الطابق الثاني، مكتب 225، شارع أم سقيم، البرشاء الأولى",
    );
    expect(streetAddress(["شارع واحد، ", "دبي"])).toBe("شارع واحد");
  });

  it("names the legal entity, and neither of its licence numbers", () => {
    expect(business.legalName).toBe("Maple Technologies Security Systems LLC");
    expect(business).not.toHaveProperty("identifier");
    expect(JSON.stringify(graph)).not.toMatch(/897839|SSP\d+/);
  });

  it("points logo and image at files that exist", () => {
    for (const url of [business.logo, business.image] as string[]) {
      expect(url.startsWith(SITE_URL)).toBe(true);
      expect(existsSync(publicFile(url))).toBe(true);
    }
  });

  it("lists only the live profiles as sameAs, never WhatsApp or a placeholder", () => {
    // WhatsApp is a chat link, not a profile; no placeholder is seeded since X came out (2026-12-13).
    expect(business).toHaveProperty("sameAs", [
      "https://www.instagram.com/smarthaus_dxb/",
      "https://www.facebook.com/profile.php?id=61596663210810",
      "https://www.linkedin.com/company/smarthaus-smart-home-automation",
      "https://www.tiktok.com/@smarthaus.home.aut",
      "https://www.snapchat.com/add/smarthaus.ae",
    ]);
  });

  it("gives the opening hours the footer shows, from the same field", () => {
    expect(business).toHaveProperty("openingHoursSpecification", {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "09:00",
      closes: "18:00",
    });
  });

  it("leaves out sameAs while no profile is live", () => {
    const socials = SITE_SETTINGS.socials.map((s) =>
      s.id === "whatsapp" ? s : { ...s, pending: true },
    );
    const node = byType(siteGraph({ ...SITE_SETTINGS, socials }, TIERS), "LocalBusiness");
    expect(node).not.toHaveProperty("sameAs");
  });

  // openingHours, the string form, is left out: the specification above says the same.
  it("names the four languages the team answers in (Shivanshu, 2026-12-18)", () => {
    expect(business.contactPoint).toHaveProperty("availableLanguage", [
      "English",
      "Arabic",
      "Hindi",
      "Malayalam",
    ]);
  });

  it("gives the price range from the lowest package's starting price, the deck's AED 16,000", () => {
    expect(Math.min(...TIERS.map((tier) => tier.price))).toBe(16000);
    expect(business).toHaveProperty("priceRange", "AED 16,000 and up");
  });

  it("reads the lowest price wherever an editor puts it, so a change in the Studio follows", () => {
    expect(priceRange([{ price: 90000 }, { price: 12500 }, { price: 25000 }])).toBe(
      "AED 12,500 and up",
    );
  });

  it("leaves out priceRange when the packages document has no package", () => {
    expect(priceRange([])).toBeUndefined();
    expect(byType(siteGraph(SITE_SETTINGS, []), "LocalBusiness")).not.toHaveProperty("priceRange");
  });

  it.each(["geo", "openingHours", "aggregateRating", "offers"])(
    "leaves out %s, which the site cannot yet back with a visible fact",
    (key) => {
      expect(business).not.toHaveProperty(key);
    },
  );

  it("has no SearchAction, because the site has no search", () => {
    expect(website).not.toHaveProperty("potentialAction");
  });
});

describe("pageGraph", () => {
  it("names the page, its URL and when its document was last edited, as the sitemap does", () => {
    const page = byType(pageGraph(contact, EDITED), "WebPage");
    expect(page).toMatchObject({
      "@id": `${SITE_URL}/contact#webpage`,
      url: `${SITE_URL}/contact`,
      name: contact.title,
      description: contact.description,
      dateModified: EDITED,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      breadcrumb: { "@id": `${SITE_URL}/contact#breadcrumb` },
    });
  });

  it("puts an inner page two deep in its breadcrumb, with positions from 1", () => {
    const crumbs = byType(pageGraph(contact), "BreadcrumbList").itemListElement as Node[];
    expect(crumbs).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "Book a site visit in Dubai",
        item: `${SITE_URL}/contact`,
      },
    ]);
  });

  it("puts the website's node on the homepage alone, in either language, and points every page to it", () => {
    for (const locale of ["en", "ar"] as const) {
      const home = pageGraph({ ...contact, path: "/", locale, title: "Smarthaus | Home" });
      expect(nodes(home).map((node) => node["@type"])).toEqual([
        "WebSite",
        "WebPage",
        "BreadcrumbList",
      ]);
      expect(byType(home, "WebSite")).toMatchObject({ url: SITE_URL, inLanguage: ["en", "ar"] });
    }
    const page = pageGraph(contact);
    expect(nodes(page).map((node) => node["@type"])).not.toContain("WebSite");
    expect(byType(page, "WebPage").isPartOf).toEqual({ "@id": `${SITE_URL}/#website` });
  });

  it("gives the homepage a one-step breadcrumb at the bare host", () => {
    const home = pageGraph({ ...contact, path: "/", title: "Smarthaus | Home" });
    expect(byType(home, "WebPage").url).toBe(SITE_URL);
    expect((byType(home, "BreadcrumbList").itemListElement as Node[]).length).toBe(1);
  });

  it("uses the template title when the page title is not absolute", () => {
    const page = pageGraph({
      ...contact,
      path: "/accessibility",
      title: "Accessibility statement",
      absolute: false,
    });
    expect(byType(page, "WebPage").name).toBe("Accessibility statement | Smarthaus");
  });

  it("refuses a noindex page: schema on a page that refuses indexing is a contradiction", () => {
    expect(() => pageGraph({ ...contact, index: false })).toThrow("noindex");
  });

  it("leaves dateModified out when the edit date is unknown, rather than inventing one", () => {
    expect(byType(pageGraph(contact), "WebPage")).not.toHaveProperty("dateModified");
  });

  it("keeps the site and page blocks together under 4KB, SEO System §9", () => {
    const bytes =
      jsonLdBytes(siteGraph(SITE_SETTINGS, TIERS)) + jsonLdBytes(pageGraph(contact, EDITED));
    expect(bytes).toBeLessThan(4096);
  });

  // The two pages with questions are the fullest, and Arabic the heavier
  // language: /ar/contact sent 4,366 bytes while a count of its characters
  // passed it at 3,588 (row 237). Held with the questions at their full budget.
  it.each(["en", "ar"] as const)(
    "keeps /contact and /faq under 4KB in bytes, questions and all, in %s",
    (locale) => {
      const site = jsonLdBytes(
        siteGraph(seedDoc("siteSettings", locale) as typeof SITE_SETTINGS, TIERS, locale),
      );
      const contactPage = seedDoc("contactPage", locale) as {
        seo: Seo;
        faqs: { question: string; answer: string }[];
      };
      const faqPage = seedDoc("faqPage", locale) as {
        seo: Seo;
        categories: { entries: (FaqText & { structured?: boolean })[] }[];
      };
      const pages: [string, Seo, FaqText[]][] = [
        ["/contact", contactPage.seo, contactPage.faqs.map((q) => ({ ...q, answer: [q.answer] }))],
        [
          "/faq",
          faqPage.seo,
          faqPage.categories.flatMap((c) => c.entries).filter((e) => e.structured),
        ],
      ];
      for (const [path, seo, questions] of pages) {
        const kept = withinBudget(questions, locale);
        expect(kept.length).toBeGreaterThanOrEqual(3);
        const bytes =
          site +
          jsonLdBytes(pageGraph({ ...seo, path, locale, index: true }, EDITED)) +
          FAQ_DATA_BUDGET[locale];
        expect(bytes).toBeLessThan(4096);
      }
    },
  );

  // A solution page carries its Service as well, so its questions get less room.
  it.each(["en", "ar"] as const)(
    "keeps every solution page under 4KB in bytes, its questions at their full budget, in %s",
    (locale) => {
      const site = jsonLdBytes(
        siteGraph(seedDoc("siteSettings", locale) as typeof SITE_SETTINGS, TIERS, locale),
      );
      for (const slug of Object.keys(SOLUTION_PAGES)) {
        const page = seedDoc(`solution-${slug}`, locale) as {
          seo: Seo;
          title: string;
          lede: string;
        };
        const graph = pageGraph(
          { ...page.seo, path: `/solutions/${slug}`, locale, index: true },
          EDITED,
          { name: page.title, description: page.lede },
        );
        expect({
          slug,
          under: site + jsonLdBytes(graph) + SOLUTION_FAQ_BUDGET[locale] < 4096,
        }).toEqual({
          slug,
          under: true,
        });
      }
    },
  );

  it("adds a service a page offers as its main entity, provided by the business, where it works", () => {
    const graph = pageGraph(contact, EDITED, {
      name: "Wall controllers",
      description: "One panel.",
    });
    const service = byType(graph, "Service");
    expect(service).toEqual({
      "@type": "Service",
      "@id": `${SITE_URL}/contact#service`,
      name: "Wall controllers",
      description: "One panel.",
      url: `${SITE_URL}/contact`,
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: byType(siteGraph(SITE_SETTINGS, TIERS), "LocalBusiness").areaServed,
    });
    expect(byType(graph, "WebPage").mainEntity).toEqual({ "@id": service["@id"] });
  });

  it.each(["en", "ar"] as const)(
    "offers every solution across the UAE, as the business does, in %s",
    (locale) => {
      const paths = Object.keys(SOLUTION_PAGES).map((slug) => `/solutions/${slug}`);
      expect(paths).toEqual(
        expect.arrayContaining(["/solutions/cameras", "/solutions/smart-lock"]),
      );
      for (const path of paths) {
        const graph = pageGraph({ ...contact, path, locale }, EDITED, {
          name: "x",
          description: "y",
        });
        expect([path, byType(graph, "Service").areaServed]).toEqual([
          path,
          { "@type": "Country", name: "United Arab Emirates" },
        ]);
      }
    },
  );

  it("names a service in the page's language, at its /ar address", () => {
    const graph = pageGraph({ ...contact, locale: "ar" }, EDITED, {
      name: "وحدات التحكم",
      description: "لوحة واحدة.",
    });
    expect(byType(graph, "Service")).toMatchObject({
      "@id": `${SITE_URL}/ar/contact#service`,
      name: "وحدات التحكم",
      url: `${SITE_URL}/ar/contact`,
    });
  });

  it("gives a page that offers no service no Service node and no main entity", () => {
    const graph = pageGraph(contact, EDITED);
    expect(nodes(graph).map((node) => node["@type"])).toEqual(["WebPage", "BreadcrumbList"]);
    expect(byType(graph, "WebPage")).not.toHaveProperty("mainEntity");
  });

  it("stays under 4KB with the longest service the seed describes", () => {
    const longest = Object.values(SOLUTION_PAGES).sort((a, b) => b.lede.length - a.lede.length)[0]!;
    const bytes =
      jsonLdBytes(siteGraph(SITE_SETTINGS, TIERS)) +
      jsonLdBytes(
        pageGraph({ ...contact, description: "x".repeat(160) }, EDITED, {
          name: longest.title,
          description: longest.lede,
        }),
      );
    expect(bytes).toBeLessThan(4096);
  });
});

describe("JsonLd", () => {
  it("counts a block in the bytes it is sent in: one for ASCII, two for an Arabic letter, six for an escaped <", () => {
    expect(jsonLdBytes({ a: "x" })).toBe(serializeJsonLd({ a: "x" }).length);
    expect(jsonLdBytes({ a: "بب" }) - jsonLdBytes({ a: "" })).toBe(4);
    expect(jsonLdBytes({ a: "<" }) - jsonLdBytes({ a: "" })).toBe(6);
    expect(jsonLdBytes({ a: "€" }) - jsonLdBytes({ a: "" })).toBe(3);
  });

  it("escapes < so a string can never close the script early, and still parses back", () => {
    const data = { name: "</script><script>alert(1)</script>" };
    const out = serializeJsonLd(data);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual(data);
  });

  it("renders one ld+json script holding the serialised data", () => {
    const { container } = render(<JsonLd data={{ a: 1 }} />);
    const scripts = container.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0]!.innerHTML)).toEqual({ a: 1 });
  });
});
