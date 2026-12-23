import Image from "next/image";

import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { getPosts, getSettings, getSolutionPage } from "../../sanity/content";
import type { Picture } from "../../sanity/types";
import { byTags, RelatedArticles } from "../Blog";
import { Button } from "../Button";
import { FaqAccordion } from "../Faq";
import { ContactCard } from "../ContactCard";
import { WorksWith } from "../WorksWith";
import { solutionIcon } from "./icons";
import styles from "./Solution.module.scss";
import { SolutionPicture } from "./SolutionPicture";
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
 * One solution's page (Figma 4903:4464). The picture is the Solutions menu's,
 * which grows into place as the page opens (lib/solution-opening.ts), so a page
 * whose item left the menu fails the build. It is the largest paint, and the
 * only picture fetched at high priority.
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
  const { features } = page;
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="solution-title">
        <div className={styles.picture} data-solution-picture={slug}>
          <SolutionPicture picture={item.image} className={styles.pictureImage} />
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

        {/* Dark, joining the Works With band (Shivanshu, 2026-12-19). */}
        <section className={styles.features} aria-labelledby="solution-features" data-ground="dark">
          <div className={styles.intro}>
            <h2 className={styles.heading} id="solution-features">
              {features.heading}
            </h2>
            <p className={styles.standfirst}>{features.standfirst}</p>
          </div>

          {/* One grid: the hairlines are its gaps, and the features flow round
              the placed picture and box. */}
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
                {/* The way to the packages (Shivanshu, 2026-12-20). */}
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
            {/* On to every question, as About and Contact (Shivanshu, 2026-12-19). */}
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
