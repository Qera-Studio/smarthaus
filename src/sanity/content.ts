// One getter per document. cache() makes every component that asks for the
// same document within one render share one fetch.
import { cache } from "react";
import { getDoc, getDocs } from "./fetch";
import type {
  AboutPage,
  BlogPage,
  ComingSoonPage,
  ConsentCopy,
  LegalDocument,
  ContactPage,
  FaqPage,
  HomePage,
  Post,
  PricingPage,
  SiteSettings,
  SolutionPage,
  VisitPage,
} from "./types";
import type { Picture } from "./localize";
import { FIXED_DOCUMENTS } from "./schema";
import type { Locale } from "../lib/locale";
import { requestLocale } from "../lib/request-locale";

/**
 * The page's language when a getter is called without one: a Server Component
 * inside a page. Route handlers and server actions are not, and pass theirs.
 */
const inPage = async (locale?: Locale) => locale ?? (await requestLocale());
const one = <T>(id: string) =>
  cache(async (locale?: Locale) => getDoc<T>(id, await inPage(locale)));

export const getSettings = one<SiteSettings>("siteSettings");
export const getContactPage = one<ContactPage>("contactPage");
export const getVisitPage = one<VisitPage>("visitPage");
export const getHomePage = one<HomePage>("homePage");
export const getAboutPage = one<AboutPage>("aboutPage");
export const getPricingPage = one<PricingPage>("pricingPage");
export const getFaqPage = one<FaqPage>("faqPage");
export const getComingSoonPage = cache(
  async (route: "solutions" | "designers" | "developers", locale?: Locale) =>
    getDoc<ComingSoonPage>(`comingSoon-${route}`, await inPage(locale)),
);

export type LegalName = "privacy" | "terms" | "accessibility";
export const getLegalDocument = cache(async (name: LegalName, locale?: Locale) =>
  getDoc<LegalDocument>(`legal-${name}`, await inPage(locale)),
);
export const getConsentCopy = one<ConsentCopy>("consentCopy");

export const getBlogPage = one<BlogPage>("blogPage");
/** Every article, newest first. One query, shared by the index and each article. */
export const getPosts = cache(async (locale?: Locale) =>
  getDocs<Post>("post", await inPage(locale)),
);
export async function getPost(slug: string, locale?: Locale): Promise<Post | undefined> {
  return (await getPosts(locale)).find((post) => post.slug === slug);
}
export const postPath = (slug: string) => `/blog/${slug}`;

/** The solutions with a page, by their id in the Solutions menu. */
export const SOLUTION_SLUGS: readonly string[] = Object.keys(FIXED_DOCUMENTS.solutionPage).map(
  (id) => id.slice("solution-".length),
);
export const getSolutionPage = cache(async (slug: string, locale?: Locale) =>
  getDoc<SolutionPage>(`solution-${slug}`, await inPage(locale)),
);
export const solutionPath = (slug: string) => `/solutions/${slug}`;

/**
 * /faq is publishable once no answer is pending and an editor has turned it on:
 * an unconfirmed figure an answer engine repeats back is worse than none.
 */
export function isFaqPublishable(page: Pick<FaqPage, "seo" | "categories">): boolean {
  const pending = page.categories.some((c) => c.entries.some((e) => e.pending));
  return Boolean(page.seo.index) && !pending;
}

type Routed = {
  seo: { index?: boolean };
  updatedAt?: string;
  /** The page's own pictures, for its sitemap entry (stock ones are left out). */
  pictures?: readonly Picture[];
};

/**
 * Every content route, with the document that decides whether it is in search
 * and when it last changed, read in English: both belong to the document, so
 * its Arabic page follows its English one. The sitemap is built from this, so it lists the
 * indexable pages exactly; src/app/__tests__/sitemap.test.ts holds it to each
 * page's own metadata.
 */
export const ROUTES: readonly { path: string; load: () => Promise<Routed> }[] = [
  { path: "/", load: () => getHomePage("en") },
  { path: "/about", load: () => getAboutPage("en") },
  { path: "/contact", load: () => getContactPage("en") },
  { path: "/visit", load: () => getVisitPage("en") },
  { path: "/packages", load: () => getPricingPage("en") },
  {
    path: "/faq",
    load: async () => {
      const page = await getFaqPage("en");
      return { ...page, seo: { ...page.seo, index: isFaqPublishable(page) } };
    },
  },
  { path: "/solutions", load: () => getComingSoonPage("solutions", "en") },
  ...SOLUTION_SLUGS.map((slug) => ({
    path: solutionPath(slug),
    load: async () => {
      const [page, { solutionsMenu }] = await Promise.all([
        getSolutionPage(slug, "en"),
        getSettings("en"),
      ]);
      const picture = solutionsMenu.items.find((item) => item.id === slug)?.image;
      return { ...page, pictures: picture ? [picture] : [] };
    },
  })),
  { path: "/designers", load: () => getComingSoonPage("designers", "en") },
  { path: "/developers", load: () => getComingSoonPage("developers", "en") },
  { path: "/privacy", load: () => getLegalDocument("privacy", "en") },
  { path: "/terms", load: () => getLegalDocument("terms", "en") },
  { path: "/accessibility", load: () => getLegalDocument("accessibility", "en") },
  { path: "/cookie-preferences", load: () => getConsentCopy("en") },
  {
    path: "/blog",
    // Dated by the newer of its own document and its newest article, since
    // the page lists them and an edited article changes it (2026-12-04).
    load: async () => {
      const [page, posts] = await Promise.all([getBlogPage("en"), getPosts("en")]);
      const dates = [page.updatedAt, ...posts.map((post) => post.updatedAt)].filter(
        (date): date is string => Boolean(date),
      );
      return { ...page, updatedAt: dates.sort().at(-1) };
    },
  },
];

/**
 * ROUTES and one route per article. The articles are content, so their routes
 * are too: the sitemap and llms.txt read this, not ROUTES alone.
 */
export async function routes(): Promise<typeof ROUTES> {
  const posts = await getPosts("en");
  return [
    ...ROUTES,
    ...posts.map((post) => ({
      path: postPath(post.slug),
      load: async () => ({ ...post, pictures: [post.image] }),
    })),
  ];
}
