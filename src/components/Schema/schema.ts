import type { PricingTier, SiteSettings } from "../../sanity/types";
import { SITE_URL } from "../../lib/contact";
import { fullTitle, SITE_NAME, type PageMetadataInput } from "../../lib/metadata";
import { DEFAULT_LOCALE, LOCALES, localePath } from "../../lib/locale";
import { ui } from "../../content/ui";

/**
 * The structured data, as plain objects so it is testable without rendering.
 * SEO System §9. Every value is a confirmed fact already published on the
 * site: the address, phone and email from the site settings in Sanity, the
 * same document the footer and the legal pages read. Not the two licence
 * numbers, which come off the site (Shivanshu, 2026-12-20). sameAs
 * lists only the profiles that are live (not pending in the Studio), and never
 * WhatsApp, a chat link rather than a profile. The opening hours are the
 * footer's (2026-11-20). The price range is the lowest package's starting
 * price, read from the packages document, as `/packages` shows it (Shivanshu,
 * 2026-12-18). Left out on purpose, because schema must match what the page
 * shows: geo (not wanted, Shivanshu 2026-11-20), a SearchAction (the site has
 * no search), and any rating or Offer.
 */

/** The canonical host. @id values are built on it so they persist across deploys. */
export { SITE_URL };

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
/** Where the business works: all seven emirates (Shivanshu, 2026-12-20). */
const AREA_SERVED = { "@type": "Country", name: "United Arab Emirates" };
/**
 * The two pages that name the SIRA licence, so they name Dubai as the area they
 * serve (checklist 184).
 */
export const DUBAI_ONLY: readonly string[] = ["/solutions/cameras", "/solutions/smart-lock"];
const DUBAI = { "@type": "City", name: "Dubai" };

/**
 * The languages the team answers in (Shivanshu, 2026-12-18). The site itself is
 * in English and Arabic; a visitor can be answered in the other two by phone.
 */
export const TEAM_LANGUAGES = ["English", "Arabic", "Hindi", "Malayalam"] as const;

/** "AED 16,000 and up": the lowest starting price, or nothing without a package. */
export function priceRange(tiers: readonly Pick<PricingTier, "price">[]): string | undefined {
  if (tiers.length === 0) return undefined;
  const lowest = Math.min(...tiers.map((tier) => tier.price));
  return `AED ${lowest.toLocaleString("en-US")} and up`;
}

/** The street part of the registered address: every line before the city. */
export function streetAddress(lines: readonly string[]): string {
  return lines.slice(0, -1).join(" ").replace(/,\s*$/, "");
}

const pageUrl = (path: string) => (path === "/" ? SITE_URL : `${SITE_URL}${path}`);
/** A page's address and its home's, in the page's language. */
const inLanguage = (input: Pick<PageMetadataInput, "locale">) => input.locale ?? DEFAULT_LOCALE;

/**
 * The business and the site, rendered once in the layout. LocalBusiness is an
 * Organization, so one node serves both, under one persistent @id (§9: no
 * duplicate types, a consistent Organization @id).
 */
export function siteGraph(
  { contact, identity, socials }: Pick<SiteSettings, "contact" | "identity" | "socials">,
  tiers: readonly Pick<PricingTier, "price">[],
) {
  const range = priceRange(tiers);
  const sameAs = socials.filter((s) => !s.pending && s.id !== "whatsapp").map((s) => s.href);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        "@id": ORG_ID,
        name: SITE_NAME,
        legalName: identity.legalName,
        url: SITE_URL,
        logo: `${SITE_URL}/icons/icon-512.png`,
        image: `${SITE_URL}/og-image.png`,
        telephone: contact.phoneE164,
        email: contact.email,
        address: {
          "@type": "PostalAddress",
          streetAddress: streetAddress(contact.addressLines),
          addressLocality: "Dubai",
          addressRegion: "Dubai",
          addressCountry: "AE",
        },
        areaServed: AREA_SERVED,
        // As the footer shows them, from the same field (src/lib/hours.ts).
        openingHoursSpecification: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: contact.hours.days,
          opens: contact.hours.opens,
          closes: contact.hours.closes,
        },
        contactPoint: {
          "@type": "ContactPoint",
          telephone: contact.phoneE164,
          email: contact.email,
          contactType: "customer service",
          areaServed: "AE",
          availableLanguage: [...TEAM_LANGUAGES],
        },
        ...(range ? { priceRange: range } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: SITE_NAME,
        inLanguage: [...LOCALES],
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

/**
 * A page's own node and its breadcrumb. Indexable pages only. `dateModified`
 * is the page document's last edit in Sanity, when known. A page that offers a
 * service (a solution page) names it as its main entity, in the words its
 * heading and lede show (SEO System §9), offered where the business works but
 * for the solutions in DUBAI_ONLY.
 */
export function pageGraph(
  input: PageMetadataInput,
  dateModified?: string,
  service?: { name: string; description: string },
) {
  const locale = inLanguage(input);
  const url = pageUrl(localePath(input.path, locale));
  const serviceId = `${url}#service`;
  if (!input.index) throw new Error(`pageGraph: ${input.path} is noindex and gets no page schema`);
  const crumbs = [{ name: ui(locale).home, url: pageUrl(localePath("/", locale)) }];
  if (input.path !== "/") crumbs.push({ name: input.title.split(" | ")[0]!, url });
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: fullTitle(input),
        description: input.description,
        inLanguage: locale,
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORG_ID },
        ...(service ? { mainEntity: { "@id": serviceId } } : {}),
        ...(dateModified ? { dateModified } : {}),
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      ...(service
        ? [
            {
              "@type": "Service",
              "@id": serviceId,
              ...service,
              url,
              provider: { "@id": ORG_ID },
              areaServed: DUBAI_ONLY.includes(input.path) ? DUBAI : AREA_SERVED,
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
    ],
  };
}

/**
 * Job titles by byline, as given (Shivanshu, 2026-12-19). The byline is free
 * text in the Studio, so a title goes only on the name it was given for: any
 * other author gets none rather than someone else's.
 */
const JOB_TITLES: Record<string, string> = { "Sunil Pareek": "Managing Director" };

/**
 * An article: its page, the article itself and a three-step breadcrumb through
 * the articles page. Indexable articles only. The author is the byline the
 * page prints, working for the business node the layout renders, which is also
 * the publisher: the articles are the business's own (checklist 137).
 */
export function articleGraph(
  input: PageMetadataInput,
  post: {
    title: string;
    author: string;
    date: string;
    updatedAt?: string;
    image: { src: string };
  },
  blog: { path: string; name: string },
) {
  const locale = inLanguage(input);
  const url = pageUrl(localePath(input.path, locale));
  if (!input.index) throw new Error(`articleGraph: ${input.path} is noindex and gets no schema`);
  const crumbs = [
    { name: ui(locale).home, url: pageUrl(localePath("/", locale)) },
    { name: blog.name, url: pageUrl(localePath(blog.path, locale)) },
    { name: post.title, url },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: fullTitle(input),
        description: input.description,
        inLanguage: locale,
        isPartOf: { "@id": WEBSITE_ID },
        ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        mainEntityOfPage: { "@id": `${url}#webpage` },
        headline: post.title,
        description: input.description,
        image: post.image.src,
        datePublished: post.date,
        ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
        author: {
          "@type": "Person",
          name: post.author,
          ...(JOB_TITLES[post.author] ? { jobTitle: JOB_TITLES[post.author] } : {}),
          worksFor: { "@id": ORG_ID },
        },
        publisher: { "@id": ORG_ID },
        inLanguage: locale,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
    ],
  };
}
