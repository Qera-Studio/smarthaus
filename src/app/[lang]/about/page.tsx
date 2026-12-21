import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";

import { ValuesHover } from "../../../components/About/ValuesHover";
import styles from "../../../components/About/About.module.scss";
import { FaqAccordion } from "../../../components/Faq";
import faq from "../../../components/Faq/Faq.module.scss";
import { ContactCard } from "../../../components/ContactCard";
import { Button } from "../../../components/Button";
import { ui } from "../../../content/ui";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { pageMetadata, seoInput, shareImage } from "../../../lib/metadata";
import { altFor } from "../../../lib/picture-alt";
import { getAboutPage, getHomePage } from "../../../sanity/content";
import type { Statement } from "../../../sanity/types";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/about";

export async function generateMetadata(): Promise<Metadata> {
  const { seo, missionImage } = await getAboutPage();
  return pageMetadata({
    ...seoInput(PATH, seo, await requestLocale()),
    ...shareImage(missionImage),
  });
}

/**
 * The About page: its opening, the approach, then the mission and the vision
 * over their photograph and the values, closing on the homepage's contact card
 * and a short FAQ. A Server Component; the only client code is the values'
 * hover (ValuesHover), and the photograph's parallax is CSS.
 *
 * It opens on its own words, not on "About Us" over a photograph of office
 * towers (the design review, 2026-12-12). The words are Shivanshu's of
 * 2026-12-19; the vision had stood there since 2026-12-12 and went back beside
 * the mission. His picture stands under them since 2026-12-21.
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

      <section aria-labelledby="about-title" data-about-hero="">
        <h1 className={styles.openingTitle} id="about-title">
          {page.opening.lead}
        </h1>
        <p className={styles.openingLead}>{page.opening.body}</p>
        {/* The page's largest paint, so fetched at once. Below md the crop is
            upright, and the picture is drawn twice as wide as the screen. */}
        {page.opening.image ? (
          <div className={styles.openingFrame}>
            <Image
              src={page.opening.image.src}
              fill
              alt={page.opening.image.alt}
              sizes="(min-width: 90rem) 1440px, (min-width: 48rem) 100vw, 200vw"
              className={styles.openingImage}
              data-parallax="opening"
              loading="eager"
              fetchPriority="high"
            />
          </div>
        ) : null}
      </section>

      <section className={styles.approach} aria-labelledby="approach" data-about-approach="">
        <h2 className={styles.approachTitle} id="approach">
          {page.approachHeading}
        </h2>
        <ul className={styles.approachGrid}>
          {page.approach.map((step) => (
            <li key={step.title} className={styles.approachCard}>
              <span className={styles.approachIcon}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a 20px SVG, as the hardware icons are */}
                <img
                  src={`/about/icons/${step.icon}`}
                  alt={altFor(step.icon, locale)}
                  width={20}
                  height={20}
                  // Below the fold. Eager, React preloaded each in the head, and
                  // a page that prefetched /about got the preloads too, unused
                  // there: a console warning apiece (2026-12-04).
                  loading="lazy"
                />
              </span>
              <div>
                <h3 className={styles.approachStep}>{step.title}</h3>
                <p className={styles.approachBody}>{step.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Mission and Vision on the photograph itself, under its dark veil
          (Shivanshu, 2026-12-19): no ground of their own below it. */}
      <div className={styles.dark} data-about-dark="" data-ground="dark">
        <div className={styles.missionMedia} data-about-mission-media="">
          <div className={styles.mediaLayer} data-parallax="mission">
            <Image
              src={page.missionImage.src}
              alt={page.missionImage.alt}
              fill
              // Below lg the band is far taller than it is wide, and the
              // picture is cut from its height.
              sizes="(min-width: 90rem) 1440px, (min-width: 64rem) 100vw, 200vw"
              className={styles.cover}
            />
          </div>
        </div>
        <section className={styles.statement} aria-labelledby="mission" data-about-mission="">
          <Pattern id="mission" title={page.missionHeading}>
            <StatementCopy statement={page.mission} />
          </Pattern>
        </section>
        <section className={styles.statement} aria-labelledby="vision" data-about-vision="">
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

      {/* The homepage's own contact card, then a short FAQ in the contact page's
          pattern below it (Shivanshu, 2026-10-07). */}
      <ContactCard title={enquiry.title} text={enquiry.standfirst} />

      <section className={styles.ruled} aria-labelledby="about-faqs" data-about-faqs="">
        <Pattern
          id="about-faqs"
          title={page.faqHeading}
          small
          foot={<Button href="/faq">{ui(locale).allQuestions}</Button>}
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
  foot,
  children,
}: {
  id: string;
  title: string;
  /** The contact page's section size, for a title that sits beside the form. */
  small?: boolean;
  /** At the section's foot, on the title's side from lg. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.pattern}>
      <h2 className={small ? styles.titleSmall : styles.title} id={id}>
        {title}
      </h2>
      <div className={styles.content}>{children}</div>
      {foot ? <div className={styles.patternFoot}>{foot}</div> : null}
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
