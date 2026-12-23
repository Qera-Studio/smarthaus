import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaqSchema } from "../../../../components/Faq";
import { JsonLd, pageGraph } from "../../../../components/Schema";
import { SolutionPage } from "../../../../components/Solution";
import { SOLUTION_FAQ_BUDGET } from "../../../../lib/faq-data";
import { pageMetadata, seoInput, shareImage } from "../../../../lib/metadata";
import {
  getSettings,
  getSolutionPage,
  SOLUTION_SLUGS,
  solutionPath,
} from "../../../../sanity/content";
import { requestLocale } from "../../../../lib/request-locale";

type Props = { params: Promise<{ slug: string }> };

/**
 * One page per solution with a document; every other address is a 404, by
 * `dynamicParams = false`: a notFound() thrown under [lang] escapes server
 * rendering in Next 16 and leaves a shell blank without JavaScript, where an
 * unmatched slug gets global-not-found.tsx whole. Safe here, not on articles:
 * the list is in the code, so a new solution ships with a deploy.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return SOLUTION_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!SOLUTION_SLUGS.includes(slug)) return {};
  const [{ seo }, { solutionsMenu }] = await Promise.all([getSolutionPage(slug), getSettings()]);
  // The page's picture is its menu item's, and its share card once it is ours.
  const picture = solutionsMenu.items.find((item) => item.id === slug)?.image;
  return pageMetadata({
    ...seoInput(solutionPath(slug), seo, await requestLocale()),
    ...shareImage(picture),
  });
}

export default async function SolutionRoute({ params }: Props) {
  const { slug } = await params;
  if (!SOLUTION_SLUGS.includes(slug)) notFound();
  const page = await getSolutionPage(slug);
  const locale = await requestLocale();
  return (
    <>
      {page.seo.index ? (
        <>
          <JsonLd
            data={pageGraph(seoInput(solutionPath(slug), page.seo, locale), page.updatedAt, {
              name: page.title,
              description: page.lede,
            })}
          />
          <FaqSchema
            locale={locale}
            budget={SOLUTION_FAQ_BUDGET}
            categories={[{ id: "solution", title: page.faqHeading, entries: page.faqs }]}
          />
        </>
      ) : null}
      <SolutionPage slug={slug} />
    </>
  );
}
