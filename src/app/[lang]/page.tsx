import { RELATED, RelatedArticles } from "../../components/Blog";
import { Bento } from "../../components/Bento";
import { Care } from "../../components/Care";
import { Connectivity } from "../../components/Connectivity";
import { ContactCard } from "../../components/ContactCard";
import { Hardware } from "../../components/Hardware";
import { HomeHero } from "../../components/HomeHero";
import { Pricing } from "../../components/Pricing";
import { ProcessCards } from "../../components/ProcessCards";
import { Stats } from "../../components/Stats";
import { JsonLd, pageGraph } from "../../components/Schema";
import { ScrollReveal } from "../../components/ScrollReveal";
import type { Metadata } from "next";
import { pageMetadata, seoInput } from "../../lib/metadata";
import { getHomePage, getPosts } from "../../sanity/content";
import { requestLocale } from "../../lib/request-locale";

// The description is the hero's published sentence, so it claims nothing the
// page does not (docs/project-guide.md, claims audit).
const PATH = "/";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getHomePage();
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

export default async function Home() {
  const [{ seo, enquiry, articlesHeading, updatedAt }, posts, locale] = await Promise.all([
    getHomePage(),
    getPosts(),
    requestLocale(),
  ]);
  const meta = seoInput(PATH, seo, locale);
  // The hero carries the page's h1.
  return (
    <>
      {meta.index ? <JsonLd data={pageGraph(meta, updatedAt)} /> : null}
      <HomeHero />
      {/* The order is Shivanshu's (2026-11-14 to 2026-12-20). */}
      <Stats />
      <Connectivity />
      {/* Visit, install, maintain (Shivanshu, 2026-12-20). */}
      <ProcessCards />
      <Hardware />
      <Bento />
      <Care />
      <Pricing />
      <ContactCard title={enquiry.title} text={enquiry.standfirst} />
      {/* The three newest articles, last, as on a solution page. */}
      <RelatedArticles
        heading={articlesHeading}
        posts={posts.slice(0, RELATED)}
        standalone
        locale={locale}
      />
      <ScrollReveal />
    </>
  );
}
