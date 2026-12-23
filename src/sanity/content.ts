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
import { SITE_URL } from "../lib/contact";
import { LOCALES, localePath, type Locale } from "../lib/locale";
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
/**
 * When an article last changed in substance: its editor's "Updated on", or its
 * publication date. Not Sanity's own edit time, which a typo, a picture's words
 * or the launch's Arabic would move (row 237). Its structured data, its share
 * card and its sitemap entry all read this.
 */
export const postModified = (post: Pick<Post, "date" | "updated">) => post.updated ?? post.date;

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
  /**
   * Sanity's own last edit, where the page's date is not it (an article, /blog):
   * what IndexNow hears of on a publish, never a date a reader or crawler sees.
   */
  editedAt?: string;
  /** The page's own pictures, for its sitemap entry (stock ones are left out). */
  pictures?: readonly Picture[];
};

const newest = (dates: readonly (string | undefined)[]) =>
  dates
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1);

/**
 * Every content route, with the document that decides whether it is in search
 * and when it last changed, read in English, which its Arabic page follows. The
 * sitemap is built from this; src/app/__tests__/sitemap.test.ts holds it to each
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
    // Dated by the newer of its own document and its newest article, which it lists.
    load: async () => {
      const [page, posts] = await Promise.all([getBlogPage("en"), getPosts("en")]);
      return {
        ...page,
        updatedAt: newest([page.updatedAt, ...posts.map(postModified)]),
        editedAt: newest([page.updatedAt, ...posts.map((post) => post.updatedAt)]),
      };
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
      load: async () => ({
        ...post,
        updatedAt: postModified(post),
        editedAt: post.updatedAt,
        pictures: [post.image],
      }),
    })),
  ];
}

/**
 * The pages in search, each by its addresses in both languages, with its
 * document: the sitemap dates them by `updatedAt`, IndexNow by `editedAt`.
 */
export async function indexedPages() {
  const pages = await Promise.all(
    (await routes()).map(async (route) => ({ path: route.path, doc: await route.load() })),
  );
  return pages
    .filter(({ doc }) => doc.seo.index)
    .map(({ path, doc }) => ({
      urls: LOCALES.map((locale) => `${SITE_URL}${localePath(path, locale)}`.replace(/\/$/, "")),
      doc,
    }));
}
