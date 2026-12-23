import { SITE_URL } from "../../../lib/contact";
import { isLocale, LOCALES, localePath, type Locale } from "../../../lib/locale";
import { feedPath, fullTitle } from "../../../lib/metadata";
import { getBlogPage, getPosts, postPath } from "../../../sanity/content";

/**
 * /feed.xml and /ar/feed.xml: the articles in search, newest first, as RSS 2.0
 * (SEO System, an RSS feed linked in the head; row 237). Each item is the
 * article's title, address, date and search description, never its text.
 * Built with the pages, and rebuilt by the same publish.
 */
export const dynamic = "force-static";
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }));

const ENTITIES: Record<string, string> = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  "'": "&apos;",
  '"': "&quot;",
};
const xml = (text: string) => text.replace(/[<>&'"]/g, (c) => ENTITIES[c]!);
const absolute = (path: string) => (path === "/" ? SITE_URL : `${SITE_URL}${path}`);

export async function buildFeed(locale: Locale): Promise<string> {
  const [page, posts] = await Promise.all([getBlogPage(locale), getPosts(locale)]);
  const items = posts
    .filter((post) => post.seo.index)
    .map((post) => {
      const link = absolute(localePath(postPath(post.slug), locale));
      return [
        "<item>",
        `<title>${xml(post.title)}</title>`,
        `<link>${link}</link>`,
        `<guid isPermaLink="true">${link}</guid>`,
        `<pubDate>${new Date(post.date).toUTCString()}</pubDate>`,
        `<description>${xml(post.seo.description)}</description>`,
        "</item>",
      ].join("");
    });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${xml(fullTitle(page.seo))}</title>`,
    `<link>${absolute(localePath("/blog", locale))}</link>`,
    `<description>${xml(page.seo.description)}</description>`,
    `<language>${locale}</language>`,
    `<atom:link href="${absolute(feedPath(locale))}" rel="self" type="application/rss+xml"/>`,
    ...items,
    "</channel>",
    "</rss>",
    "",
  ].join("\n");
}

export async function GET(_request: Request, { params }: RouteContext<"/[lang]/feed.xml">) {
  const { lang } = await params;
  if (!isLocale(lang)) return new Response(null, { status: 404 });
  return new Response(await buildFeed(lang), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
