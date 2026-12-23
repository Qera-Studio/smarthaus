import type { Metadata } from "next";
import Image from "next/image";

import { Button } from "../../../components/Button";
import { ClosingCta } from "../../../components/ClosingCta";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { PricingComparison } from "../../../components/PricingComparison";
import { PricingTiers } from "../../../components/PricingTiers";
import styles from "./page.module.scss";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getPricingPage } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/packages";

/** "Show in search" on the pricing document decides the robots line and the sitemap entry. */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPricingPage();
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

/**
 * The packages page (/pricing redirects here): the cards, the device table, the
 * deck's notes, then the questions a price raises. Not LegalPage, whose rail and
 * prose column a row of cards does not want. The cards are h2 here and h3 on
 * the homepage, hence PricingTiers' headingLevel.
 */
export default async function PricingPage() {
  const page = await getPricingPage();
  return (
    <div className={styles.page}>
      {/* No Offer: a starting price is not the price (PricingTiers). */}
      {page.seo.index ? (
        <JsonLd data={pageGraph(seoInput(PATH, page.seo, await requestLocale()), page.updatedAt)} />
      ) : null}

      <header className={styles.header}>
        <h1 className={styles.title}>{page.title}</h1>
        <p className={styles.standfirst}>{page.standfirst}</p>
      </header>

      <PricingTiers headingLevel="h2" prices />

      {/* One button for the four (Shivanshu, 2026-12-19): every package goes to
          the same form, and a package is not a checkout. */}
      <div className={styles.visit}>
        <Button href="/visit">{page.tierCta}</Button>
      </div>

      {/* No captions: the package notes say the exact products are settled in
          the proposal (Shivanshu, 2026-12-20). */}
      <ul className={styles.pictures}>
        {page.pictures.map(({ src, alt }) => (
          <li key={src} className={styles.picture}>
            <Image
              src={src}
              alt={alt}
              fill
              // Below md the first runs full width and the other two share a row.
              sizes="(min-width: 90rem) 30rem, (min-width: 48rem) 33vw, 100vw"
              className={styles.pictureImage}
            />
          </li>
        ))}
      </ul>

      <PricingComparison />

      {/* An ordered list, as the deck numbers them. */}
      <section className={styles.section} aria-labelledby="pricing-notes">
        <h2 className={styles.sectionTitle} id="pricing-notes">
          {page.notesHeading}
        </h2>
        <ol className={styles.notes}>
          {page.notes.map((note) => (
            <li key={note} className={styles.note}>
              {note}
            </li>
          ))}
        </ol>
      </section>

      {/* Six questions, not the full FAQ, which the closing prompt links. */}
      <section className={styles.section} aria-labelledby="pricing-faqs">
        <h2 className={styles.sectionTitle} id="pricing-faqs">
          {page.faqHeading}
        </h2>
        <div className={styles.faqs}>
          {page.faqs.map(({ id, question, answer }) => (
            // Native details: keyboard and no-JS for free; `name` makes them exclusive.
            <details key={id} className={styles.faq} name="pricing-faq">
              <summary className={styles.faqQuestion}>
                <span>{question}</span>
                <Chevron />
              </summary>
              {answer.map((paragraph) => (
                <p key={paragraph} className={styles.faqAnswer}>
                  {paragraph}
                </p>
              ))}
            </details>
          ))}
        </div>
      </section>

      <ClosingCta
        heading={page.closing.heading}
        body={page.closing.body}
        href="/visit"
        label={page.closing.cta}
        // Optional in the Studio: left empty, there is no second link, not an empty pill.
        secondary={
          page.closing.secondary ? { href: "/faq", label: page.closing.secondary } : undefined
        }
      />
    </div>
  );
}

function Chevron() {
  return (
    <svg
      className={styles.faqChevron}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
