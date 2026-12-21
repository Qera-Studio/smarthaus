import Image from "next/image";

import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { solutionPictureProps } from "../../lib/solution-picture";
import { getPosts, getSettings, getSolutionPage } from "../../sanity/content";
import type { Picture } from "../../sanity/types";
import { byTags, RelatedArticles } from "../Blog";
import { Button } from "../Button";
import { FaqAccordion } from "../Faq";
import { ContactCard } from "../ContactCard";
import { WorksWith } from "../WorksWith";
import { solutionIcon } from "./icons";
import styles from "./Solution.module.scss";
import { TurningPictures } from "./TurningPictures";

/** A picture filling the features grid's frame, `onTop` of the one it takes turns with. */
function FeaturePicture({ picture, onTop }: { picture: Picture; onTop?: boolean }) {
  return (
    <Image
      src={picture.src}
      alt={picture.alt}
      fill
      sizes="(min-width: 64rem) 40vw, (min-width: 48rem) 100vw, 100vw"
      data-top={onTop ? "" : undefined}
    />
  );
}

/**
 * One solution's page (Figma 4903:4464, Shivanshu 2026-11-15): its picture on
 * the screen's left half and its name beside it; nine features round a
 * picture, or two taking turns, and a dark box that asks for a visit; then
 * the questions, the contact card and the articles, in that order on every
 * solution page. The three process cards under the features went to the
 * homepage (Shivanshu, 2026-12-20; ProcessCards).
 *
 * The picture is the Solutions menu's own, which the menu grows into this
 * place when it opens the page (SolutionsMenu.tsx). It and the copy are
 * marked by data attributes for that, and the picture is the page's largest
 * paint, so it alone is fetched at high priority. A page whose item has gone
 * from the menu has no picture, and fails the build.
 */
export async function SolutionPage({
  slug,
}: {
  /** The solution's id in the Solutions menu, and its address. */
  slug: string;
}) {
  const [page, { solutionsMenu }, posts, locale] = await Promise.all([
    getSolutionPage(slug),
    getSettings(),
    getPosts(),
    requestLocale(),
  ]);
  const item = solutionsMenu.items.find((entry) => entry.id === slug);
  if (!item) throw new Error(`Solution page "${slug}": no item with that id in the Solutions menu`);
  const picture = item.image;
  const { features } = page;
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="solution-title">
        <div className={styles.picture} data-solution-picture={slug}>
          <Image
            {...solutionPictureProps(picture)}
            alt={picture.alt}
            className={styles.pictureImage}
            loading="eager"
            fetchPriority="high"
          />
        </div>
        <div className={styles.copy} data-solution-copy="">
          <h1 className={styles.title} id="solution-title">
            {page.title}
          </h1>
          <p className={styles.lede}>{page.lede}</p>
        </div>
      </section>

      <div className={styles.body}>
        <WorksWith slug={slug} />

        {/* On the dark ground, joining the Works With band above it
            (Shivanshu, 2026-12-19): the light focus ring and cursor dot. */}
        <section className={styles.features} aria-labelledby="solution-features" data-ground="dark">
          <div className={styles.intro}>
            <h2 className={styles.heading} id="solution-features">
              {features.heading}
            </h2>
            <p className={styles.standfirst}>{features.standfirst}</p>
          </div>

          {/* Nine boxes round a picture and the dark box. One grid, so the
              hairlines between them are its gaps; the picture and the box are
              placed, and the features flow round them in order. */}
          <div className={styles.grid}>
            {features.items.map(({ icon, title, text }) => {
              const Icon = solutionIcon(icon);
              return (
                <div key={title} className={styles.feature} data-hover-ground="light">
                  <span className={styles.icon}>
                    <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className={styles.featureTitle}>{title}</h3>
                    <p className={styles.featureText}>{text}</p>
                  </div>
                </div>
              );
            })}
            <div className={styles.featureImage}>
              {features.secondImage ? (
                <TurningPictures second={<FeaturePicture picture={features.secondImage} />}>
                  <FeaturePicture picture={features.image} onTop />
                </TurningPictures>
              ) : (
                <FeaturePicture picture={features.image} />
              )}
            </div>
            <div className={styles.slab}>
              <p className={styles.slabText}>{features.ctaText}</p>
              <div className={styles.slabActions}>
                {/* The way to the packages, which nothing on these pages
                    linked to but the menu (Shivanshu, 2026-12-20). */}
                <Button href="/packages" variant="outline">
                  {ui(locale).seePackages}
                </Button>
                <Button href="/visit" variant="inverse">
                  {features.ctaLabel}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.ruled} aria-labelledby="solution-faqs">
          <div className={styles.pattern}>
            <h2 className={styles.patternTitle} id="solution-faqs">
              {page.faqHeading}
            </h2>
            <div className={styles.rows}>
              {page.faqs.map((entry) => (
                <FaqAccordion key={entry.id} entry={entry} group="solution-faq" />
              ))}
            </div>
            {/* The way on to every question, as About and Contact have it
                (Shivanshu, 2026-12-19): at the section's foot, on the title's side. */}
            <div className={styles.patternFoot}>
              <Button href="/faq">{ui(locale).allQuestions}</Button>
            </div>
          </div>
        </section>

        <ContactCard title={page.enquiry.title} text={page.enquiry.standfirst} />

        <RelatedArticles
          heading={page.articlesHeading}
          posts={byTags([page.articlesTag], posts)}
          standalone
          locale={locale}
        />
      </div>
    </div>
  );
}
