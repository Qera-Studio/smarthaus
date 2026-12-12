import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";

import { ValuesHover } from "../../../components/About/ValuesHover";
import styles from "../../../components/About/About.module.scss";
import { FaqAccordion } from "../../../components/Faq";
import faq from "../../../components/Faq/Faq.module.scss";
import { HomeEnquiry } from "../../../components/HomeEnquiry";
import { LocaleLink } from "../../../components/LocaleLink/LocaleLink";
import { ui } from "../../../content/ui";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { altFor } from "../../../lib/picture-alt";
import { getAboutPage, getHomePage } from "../../../sanity/content";
import type { Statement } from "../../../sanity/types";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/about";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getAboutPage();
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

/**
 * The About page: a hero, the approach, then mission, vision and values,
 * from Shivanshu's mockups of 2026-10-07, closing on the homepage's
 * enquiry form and a short FAQ. A Server Component; the only client code is the
 * values' hover (ValuesHover), and the hero's parallax is CSS.
 *
 * Both photographs are decorative (empty alt): the words carry the meaning,
 * and the h1 says what the hero is.
 */
export default async function AboutPage() {
  const [page, { enquiry }, locale] = await Promise.all([
    getAboutPage(),
    getHomePage(),
    requestLocale(),
  ]);
  return (
    <div className={styles.page}>
      {page.seo.index ? (
        <JsonLd data={pageGraph(seoInput(PATH, page.seo, locale), page.updatedAt)} />
      ) : null}

      <section className={styles.hero} aria-labelledby="about-title" data-about-hero="">
        <div className={styles.heroLayer} data-parallax="hero">
          <Image
            src={page.heroImage.src}
            alt={page.heroImage.alt}
            fill
            // The page's LCP. `priority` is deprecated in Next 16; the docs
            // recommend these two over `preload`.
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1440px) 1376px, 100vw"
            className={styles.cover}
          />
        </div>
        <h1 className={styles.heroTitle} id="about-title">
          {page.title}
        </h1>
      </section>

      <section className={styles.approach} aria-labelledby="approach" data-about-approach="">
        <h2 className={styles.approachTitle} id="approach">
          {page.approachHeading}
        </h2>
        <ul className={styles.approachGrid}>
          {page.approach.map((step) => (
            <li key={step.title} className={styles.approachCard}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a 32px SVG, as the hardware icons are */}
              <img
                className={styles.approachIcon}
                src={`/about/icons/${step.icon}`}
                alt={altFor(step.icon, locale)}
                width={32}
                height={32}
                // Below the fold. Eager, React preloaded each in the head, and
                // a page that prefetched /about got the preloads too, unused
                // there: a console warning apiece (2026-12-04).
                loading="lazy"
              />
              <div>
                <h3 className={styles.approachStep}>{step.title}</h3>
                <p className={styles.approachBody}>{step.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* One dark band for the photograph, Mission and Vision (Shivanshu,
          2026-10-07): two sections in it, so each keeps its own landmark. */}
      <div className={styles.dark} data-about-dark="" data-ground="dark">
        <div className={styles.missionMedia} data-about-mission-media="">
          <div className={styles.mediaLayer} data-parallax="mission">
            <Image
              src={page.missionImage.src}
              alt={page.missionImage.alt}
              fill
              sizes="100vw"
              className={styles.cover}
            />
          </div>
        </div>
        <section className={styles.darkSection} aria-labelledby="mission" data-about-mission="">
          <Pattern id="mission" title={page.missionHeading}>
            <StatementCopy statement={page.mission} />
          </Pattern>
        </section>
        <section
          className={`${styles.darkSection} ${styles.darkRuled}`}
          aria-labelledby="vision"
          data-about-vision=""
        >
          <Pattern id="vision" title={page.visionHeading}>
            <StatementCopy statement={page.vision} />
          </Pattern>
        </section>
      </div>

      <section className={styles.ruled} aria-labelledby="values" data-about-values="">
        <Pattern id="values" title={page.valuesHeading}>
          <ValuesHover className={styles.rows}>
            {page.values.map((value, index) => (
              <details key={value.title} className={faq.entry} name="values">
                <summary className={faq.question}>
                  <span className={faq.questionText}>{value.title}</span>
                  <span className={styles.number} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </summary>
                <div className={faq.answer}>
                  <p>{value.body}</p>
                </div>
              </details>
            ))}
          </ValuesHover>
        </Pattern>
      </section>

      {/* The homepage's own enquiry, then a short FAQ in the contact page's
          pattern below it (Shivanshu, 2026-10-07). */}
      <HomeEnquiry title={enquiry.title} standfirst={enquiry.standfirst} />

      <section className={styles.ruled} aria-labelledby="about-faqs" data-about-faqs="">
        <Pattern
          id="about-faqs"
          title={page.faqHeading}
          small
          under={
            <LocaleLink className={styles.textLink} href="/faq">
              {ui(locale).allQuestions}
            </LocaleLink>
          }
        >
          <div className={styles.rows}>
            {page.faqs.map((entry) => (
              <FaqAccordion key={entry.id} entry={entry} group="about-faq" />
            ))}
          </div>
        </Pattern>
      </section>
    </div>
  );
}

/** The house section pattern: the title on the left half, the content on the right. */
function Pattern({
  id,
  title,
  small = false,
  under,
  children,
}: {
  id: string;
  title: string;
  /** The contact page's section size, for a title that sits beside the form. */
  small?: boolean;
  /** Under the title, so the left column is more than a heading. */
  under?: ReactNode;
  children: ReactNode;
}) {
  const heading = (
    <h2 className={small ? styles.titleSmall : styles.title} id={id}>
      {title}
    </h2>
  );
  return (
    <div className={styles.pattern}>
      {under ? (
        <div className={styles.patternHead}>
          {heading}
          {under}
        </div>
      ) : (
        heading
      )}
      <div className={styles.content}>{children}</div>
    </div>
  );
}

function StatementCopy({ statement }: { statement: Statement }) {
  return (
    <>
      <p className={styles.lead}>{statement.lead}</p>
      <p className={styles.body}>{statement.body}</p>
    </>
  );
}
