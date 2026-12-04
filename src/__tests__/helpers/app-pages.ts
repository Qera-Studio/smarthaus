import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Metadata } from "next";
import { lang } from "next/root-params";
import { POSTS } from "../../../sanity/seed/blog";
import { SOLUTION_PAGES } from "../../../sanity/seed/solutions";
import type { Locale } from "../../lib/locale";

const APP = join(__dirname, "../../app/[lang]");

/**
 * Every page under src/app/[lang], as [route, file, slug], by its English
 * address: [lang] is the locale, and English has no prefix. A [slug] page is
 * one file for many routes, listed once per seeded article or solution page.
 * The catch-all is the 404, not a page. Three places even with no slug:
 * it.each hands a row's missing argument the test's done callback.
 */
export function appPages(): [string, string, string | undefined][] {
  const out: [string, string, string | undefined][] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== "__tests__" && name !== "[...rest]") walk(full);
      } else if (name === "page.tsx") {
        const rel = relative(APP, dir).split(sep).join("/");
        const route = rel ? `/${rel}` : "/";
        if (route.includes("[slug]")) {
          const slugs = route.startsWith("/solutions/")
            ? Object.keys(SOLUTION_PAGES)
            : POSTS.map((post) => post.slug);
          for (const slug of slugs) out.push([route.replace("[slug]", slug), full, slug]);
        } else out.push([route, full, undefined]);
      }
    }
  };
  walk(APP);
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}

/** A page's metadata in a language, asked for as Next asks for it. */
export async function metadataOf(file: string, locale: Locale, slug?: string): Promise<Metadata> {
  const page = (await import(file)) as {
    metadata?: Metadata;
    generateMetadata?: (props: { params: Promise<object> }) => Promise<Metadata>;
  };
  jest.mocked(lang).mockImplementation(async () => locale);
  try {
    return (
      page.metadata ??
      (await page.generateMetadata!({
        params: Promise.resolve({ lang: locale, ...(slug ? { slug } : {}) }),
      }))
    );
  } finally {
    jest.mocked(lang).mockImplementation(async () => "en");
  }
}
