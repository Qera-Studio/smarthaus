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

// ---------------------------------------------------------------------------
// LAUNCH GATE ITEM
//
// Answers holding an unconfirmed fact carry a pending note in the Studio (the
// founding year, the assessment fee, what the price includes, the payment
// split, the three designer commitments), and a {braced} value renders
// through the <Placeholder> marker. The schema refuses a brace without a note.
//
// While any note remains the page ships noindex and emits no schema, whatever
// "Show in search" says: an unconfirmed figure that an answer engine repeats
// back is worse than no answer at all (AGENTS.md, claims audit). The last
// note was cleared on 2026-11-19, so the page is in search with its page and
// breadcrumb schema, and the sitemap follows the page's own metadata.
//
// Its FAQPage carries only the questions ticked for it in the Studio: all
// forty come to about 11.5 KB, and SEO System §9 keeps a page's JSON-LD under
// 4 KB. The Studio refuses a set over FAQ_DATA_BUDGET, and so does the build.
// ---------------------------------------------------------------------------

export async function generateMetadata(): Promise<Metadata> {
  const page = await getFaqPage();
  return pageMetadata(
    seoInput(PATH, { ...page.seo, index: isFaqPublishable(page) }, await requestLocale()),
  );
}

export default async function FaqPage() {
  const page = await getFaqPage();
  // The ToC rail entries, derived from the content rather than restated: the
  // rail and the headings both read the categories, so a category cannot
  // appear in one and not the other.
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
        // The standfirst is a plain string prop, so the "ask it directly" link
        // cannot live in it. It is carried by the intro paragraph below
        // instead, which keeps the contact route one click from the top of the
        // page without turning the shell's prop into a ReactNode for one page.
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

      {/*
        Outside LegalPage, not inside it: that component lays its children into
        the prose column beside the ToC rail, and this is a full-width centred
        band. Nesting it would have indented it under the rail and broken the
        centring on desktop.

        The copy carries no figures or commitments on purpose. /faq is still
        gated (isFaqPublishable) precisely because several answers hold
        unconfirmed numbers, so a closing prompt that invited a claim would be
        the wrong thing to add to this page of all pages.
      */}
      <ClosingCta
        heading={page.closing.heading}
        // No em dash: the house rule the legal, placeholder and contact pages
        // all assert, and e2e/faq.spec.ts checks the collapsed answers too.
        //
        // Deliberately not a second "we'd rather answer it than have you
        // guess" either. The intro paragraph at the top of the page already
        // says that, and repeating a line verbatim at the foot reads as
        // filler rather than as a close.
        body={page.closing.body}
        href="/contact"
        label={page.closing.cta}
      />
    </div>
  );
}
