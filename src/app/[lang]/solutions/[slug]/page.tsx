import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd, pageGraph } from "../../../../components/Schema";
import { SolutionPage } from "../../../../components/Solution";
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
 * One page per solution with a document; every other address is a 404.
 *
 * `dynamicParams = false` serves that 404 without rendering this page: a
 * notFound() thrown under [lang] escapes server rendering in Next 16 and
 * leaves an empty error shell, blank without JavaScript, where an unmatched
 * slug gets src/app/global-not-found.tsx, whole in its HTML. Safe here, not
 * on articles: the list is in the code, so a new solution ships with a deploy.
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
  return (
    <>
      {page.seo.index ? (
        <JsonLd
          data={pageGraph(
            seoInput(solutionPath(slug), page.seo, await requestLocale()),
            page.updatedAt,
            { name: page.title, description: page.lede },
          )}
        />
      ) : null}
      <SolutionPage slug={slug} />
    </>
  );
}
