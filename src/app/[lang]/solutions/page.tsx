import type { Metadata } from "next";
import { ComingSoon } from "../../../components/ComingSoon";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getComingSoonPage } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/solutions";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getComingSoonPage("solutions");
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

export default async function SolutionsPage() {
  const { blurb } = await getComingSoonPage("solutions");
  return <ComingSoon blurb={blurb} />;
}
