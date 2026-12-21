import type { Metadata } from "next";
import { LocaleLink as Link } from "../../../components/LocaleLink";
import { FaqAccordion, FaqSchema } from "../../../components/Faq";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { LegalPage, LegalSectionBlock, type LegalSection } from "../../../components/LegalPage";
import { ClosingCta } from "../../../components/ClosingCta";
import styles from "../../../components/Faq/Faq.module.scss";
import { FAQ_DATA_BUDGET, faqDataSize } from "../../../lib/faq-data";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getFaqPage, isFaqPublishable } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/faq";

// LAUNCH GATE: an answer holding an unconfirmed fact carries a pending note in
// the Studio, and its {braced} value renders as a <Placeholder>. While any note
// remains the page is noindex with no schema, whatever "Show in search" says: an
// unconfirmed figure an answer engine repeats is worse than no answer
// (docs/project-guide.md, claims audit).
//
// Its FAQPage carries only the questions ticked for it: all forty come to about
// 11.5 KB, and SEO System §9 keeps a page's JSON-LD under 4 KB. The Studio and
// the build both refuse a set over FAQ_DATA_BUDGET.

export async function generateMetadata(): Promise<Metadata> {
  const page = await getFaqPage();
  return pageMetadata(
    seoInput(PATH, { ...page.seo, index: isFaqPublishable(page) }, await requestLocale()),
  );
}

export default async function FaqPage() {
  const page = await getFaqPage();
  // From the categories, so the rail and the headings cannot disagree.
  const sections: readonly LegalSection[] = page.categories.map(({ id, title, short }) => ({
    id,
    title,
    short,
  }));
  const structured = page.categories
    .map((category) => ({ ...category, entries: category.entries.filter((e) => e.structured) }))
    .filter((category) => category.entries.length > 0);
  const size = faqDataSize(structured.flatMap((category) => category.entries));
  if (size > FAQ_DATA_BUDGET) {
    throw new Error(
      `/faq: the questions ticked for its FAQPage come to ${size} characters, over ${FAQ_DATA_BUDGET}`,
    );
  }
  return (
    <div className={styles.shell}>
      {isFaqPublishable(page) ? (
        <>
          <JsonLd
            data={pageGraph(seoInput(PATH, page.seo, await requestLocale()), page.updatedAt)}
          />
          {structured.length > 0 ? <FaqSchema categories={structured} /> : null}
        </>
      ) : null}

      <LegalPage
        title={page.title}
        // A plain string, so the "ask it directly" link is in the intro below.
        standfirst={page.standfirst}
        sections={sections}
      >
        <p className={styles.intro}>
          {page.intro.before} <Link href="/contact">{page.intro.link}</Link>
          {page.intro.after}
        </p>

        {page.categories.map((category) => (
          <LegalSectionBlock key={category.id} section={category}>
            <div className={styles.list}>
              {category.entries.map((entry) => (
                <FaqAccordion key={entry.id} entry={entry} />
              ))}
            </div>
          </LegalSectionBlock>
        ))}
      </LegalPage>

      {/* Outside LegalPage, whose prose column beside the rail would indent this
          full-width band. */}
      <ClosingCta
        heading={page.closing.heading}
        body={page.closing.body}
        href="/contact"
        label={page.closing.cta}
      />
    </div>
  );
}
