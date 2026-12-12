import { RELATED, RelatedArticles } from "../../components/Blog";
import { Care } from "../../components/Care";
import { Connectivity } from "../../components/Connectivity";
import { Hardware } from "../../components/Hardware";
import { HomeHero } from "../../components/HomeHero";
import { HomeEnquiry } from "../../components/HomeEnquiry";
import { Pricing } from "../../components/Pricing";
import { Process } from "../../components/Process";
import { Stats } from "../../components/Stats";
import { JsonLd, pageGraph } from "../../components/Schema";
import { ScrollReveal } from "../../components/ScrollReveal";
import type { Metadata } from "next";
import { pageMetadata, seoInput } from "../../lib/metadata";
import { getHomePage, getPosts } from "../../sanity/content";
import { requestLocale } from "../../lib/request-locale";

// The homepage's own metadata. Without it the page inherited the layout's
// defaults, which is how every other page ended up with og:url "/" too.
// The description is the hero's published sentence, so it claims nothing the
// page does not (AGENTS.md, claims audit).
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
      {/* FluidHero is unmounted, not deleted (2026-10-28), like the villa;
          src/components/FluidHero stays intact. */}
      <HomeHero />
      {/* The partner cards are unmounted, not deleted (2026-11-14): TIS and
          Fibaro are in the hero's logo rail now. src/components/Partners and
          its content stay intact, as src/components/Maple does. */}
      {/* What Smarthaus has done, and the standards it connects (under the
          figures: Shivanshu, 2026-11-16); what the house is made of; how it
          gets installed; then keeping it running, and the levels (the figures
          above the hardware: Shivanshu, 2026-11-14). The hardware and the
          Process stack are two sections side by side: Process no longer holds
          the hardware still under its first sheet (Shivanshu, 2026-12-12). */}
      <Stats />
      <Connectivity />
      <Hardware />
      <Process />
      <Care />
      <Pricing />
      <HomeEnquiry title={enquiry.title} standfirst={enquiry.standfirst} />
      {/* The three newest articles, last, directly above the footer, as at
          the foot of a solution page (Shivanshu, 2026-11-20). */}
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
