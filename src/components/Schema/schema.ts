import type { PricingTier, SiteSettings } from "../../sanity/types";
import { SITE_URL } from "../../lib/contact";
import { fullTitle, SITE_NAME, type PageMetadataInput } from "../../lib/metadata";
import { DEFAULT_LOCALE, LOCALES, localePath, type Locale } from "../../lib/locale";
import { ui } from "../../content/ui";

/**
 * The structured data as plain objects (SEO System §9). Only confirmed facts
 * the site already shows, from the same Sanity settings as the footer; the
 * parent is the footer's "Brand by" company, on its own site. Not the licence
 * numbers (Shivanshu, 2026-12-20). sameAs: live profiles only, never
 * WhatsApp. Left out on purpose: geo (not wanted), a SearchAction (no search),
 * any rating or Offer.
 */

/** The canonical host. @id values are built on it so they persist across deploys. */
export { SITE_URL };

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
/** Where every service is offered: all seven emirates (Shivanshu, 2026-12-21). */
const AREA_SERVED = { "@type": "Country", name: "United Arab Emirates" };

/** What the business is, in each language: the FAQ's and About's approved words (Content, row 237). */
export const BUSINESS_DESCRIPTION: Record<Locale, string> = {
  en: "Smarthaus is one team in Dubai, operating since 2019, that designs, installs and maintains home automation and security for homes anywhere in the UAE.",
  ar: "Smarthaus فريق واحد في دبي يعمل منذ 2019، يصمّم أنظمة أتمتة المنزل والأمن ويركّبها ويتولى صيانتها للمنازل في أي مكان في الإمارات.",
};

/** The languages the team answers in (Shivanshu, 2026-12-18), beyond the site's two. */
export const TEAM_LANGUAGES = ["English", "Arabic", "Hindi", "Malayalam"] as const;

/** "AED 16,000 and up": the lowest starting price, or nothing without a package. */
export function priceRange(tiers: readonly Pick<PricingTier, "price">[]): string | undefined {
  if (tiers.length === 0) return undefined;
  const lowest = Math.min(...tiers.map((tier) => tier.price));
  return `AED ${lowest.toLocaleString("en-US")} and up`;
}

/**
 * The street part of the registered address: every line before the city,
 * without the comma that ends it, Latin or Arabic (،).
 */
export function streetAddress(lines: readonly string[]): string {
  return lines
    .slice(0, -1)
    .join(" ")
    .replace(/[,،]\s*$/, "");
}

const pageUrl = (path: string) => (path === "/" ? SITE_URL : `${SITE_URL}${path}`);
const inLanguage = (input: Pick<PageMetadataInput, "locale">) => input.locale ?? DEFAULT_LOCALE;

/**
 * The business, rendered once in the layout, on every page. LocalBusiness is an
 * Organization, so one node serves both, under one persistent @id (§9: no
 * duplicate types, a consistent Organization @id). The site's own node is the
 * homepage's alone (websiteNode), where Google reads a site's name; on every
 * other page it cost 187 bytes of the 4 KB (row 237).
 */
export function siteGraph(
  {
    contact,
    identity,
    socials,
    footer,
  }: Pick<SiteSettings, "contact" | "identity" | "socials" | "footer">,
  tiers: readonly Pick<PricingTier, "price">[],
  locale: Locale = DEFAULT_LOCALE,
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
        description: BUSINESS_DESCRIPTION[locale],
        parentOrganization: {
          "@type": "Organization",
          name: identity.legalName,
          url: footer.parentHref,
        },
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
    ],
  };
}

const websiteNode = {
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  url: SITE_URL,
  name: SITE_NAME,
  inLanguage: [...LOCALES],
  publisher: { "@id": ORG_ID },
};

/**
 * A page's own node and its breadcrumb, for indexable pages only. A solution
 * page names its service as its main entity, in its heading's and lede's words.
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
      ...(input.path === "/" ? [websiteNode] : []),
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
              areaServed: AREA_SERVED,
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

/** Job titles by byline (Shivanshu, 2026-12-19); any other author gets none. */
const JOB_TITLES: Record<string, string> = { "Sunil Pareek": "Managing Director" };

/**
 * An article's page, the article and a three-step breadcrumb, for indexable
 * articles only. The business is both the author's employer and the publisher.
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
