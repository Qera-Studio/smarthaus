import { POSTS } from "../sanity/seed/blog";
import { SOLUTION_PAGES } from "../sanity/seed/solutions";

/**
 * Every page a visitor can reach, as the ci dataset holds them, and one
 * address that is not a page, for the 404. The specs that must cover the whole
 * site read this, so a new page is covered by adding it once.
 */
export const ROUTES: readonly string[] = [
  "/",
  "/about",
  "/contact",
  "/visit",
  "/packages",
  "/faq",
  "/privacy",
  "/terms",
  "/accessibility",
  "/cookie-preferences",
  "/solutions",
  ...Object.keys(SOLUTION_PAGES).map((slug) => `/solutions/${slug}`),
  "/blog",
  ...POSTS.map(({ slug }) => `/blog/${slug}`),
  "/designers",
  "/developers",
  "/this-page-does-not-exist",
];
