import Image from "next/image";
import { preload } from "react-dom";

import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { getHomePage } from "../../sanity/content";
import type { HeroCard } from "../../sanity/types";
import { LocaleLink as Link } from "../LocaleLink";
import { Words } from "../Words";
import { BRAND_RUNS, BRANDS } from "./brands";
import { GlassCanvas } from "./GlassCanvas";
import { HeroLead } from "./HeroLead";
import { StripControls } from "./StripControls";
import styles from "./HomeHero.module.scss";

// Copy and cards are the homepage document in Sanity. The proof line states
// confirmed claims; a new one is asked first (docs/project-guide.md, claims audit).

/**
 * The blurred ring behind the glass (scripts/bake-glass-ground.mjs): the
 * stylesheet's ground and GlassCanvas's texture, one file.
 */
export const GROUND = "/hero/glass/ground.webp";

/** The cards the strip runs past on its way in, ahead of the first. */
export const LEAD_CARDS = 2;

/**
 * How a card loads: "first" at high priority, "eager" at the default, "late"
 * at low. Never lazy: the strip moves cards on screen by a GPU transform, and
 * Chrome left lazy ones blank.
 */
type Load = "first" | "eager" | "late";

function Card({ item, load, copy }: { item: HeroCard; load: Load; copy?: boolean }) {
  return (
    <li className={styles.card}>
      <Image
        className={styles.image}
        src={item.image.src}
        width={item.image.width}
        height={item.image.height}
        alt={item.image.alt}
        sizes="(min-width: 64rem) 30vw, 20rem"
        loading="eager"
        fetchPriority={load === "first" ? "high" : load === "late" ? "low" : undefined}
      />
      {/* The whole card is the link; the tag is its words, which the strip's
          label reads for a mouse (StripControls). */}
      {item.href && (
        <Link className={styles.link} href={item.href} tabIndex={copy ? -1 : undefined}>
          <span className={styles.tag} data-tag="">
            {item.cta}
          </span>
        </Link>
      )}
    </li>
  );
}

/** One mark: a small SVG or PNG, which next/image would only wrap in a loader it cannot use. */
function Mark({ brand }: { brand: (typeof BRANDS)[number] }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.brand}
      src={`/hero/brands/${brand.logo}`}
      alt={brand.name}
      width={brand.width}
      height={brand.height}
    />
  );
}

/** The makers' marks: one list, then the drift's copies hidden from AT, so each is heard once. */
function Brands({ label }: { label: string }) {
  return (
    <>
      <ul className={styles.brandList} aria-label={label}>
        {BRANDS.map((brand) => (
          <li key={brand.name}>
            <Mark brand={brand} />
          </li>
        ))}
      </ul>
      {Array.from({ length: BRAND_RUNS - 1 }, (_, run) => (
        <div key={run} className={styles.brandList} aria-hidden="true" data-copy="">
          {BRANDS.map((brand) => (
            <Mark key={brand.name} brand={brand} />
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * The homepage hero (Figma 4886:1856): reeded glass over a blurred ring, the
 * title, lede, email field, proofs and makers' marks, and under it the strip
 * of images drifting on a CSS animation over two copies of the list.
 *
 * The second copy is hidden from AT and out of the tab order; the lead cards
 * are inert, since only the opening shows them. StripControls holds the pause
 * button WCAG 2.2.2 asks for. Under reduced motion the strip scrolls instead.
 *
 * The h1 is the page's only one. The largest paint is usually the ground
 * picture, preloaded at high priority; the first card is fetched high too.
 */
export async function HomeHero() {
  const [{ hero }, locale] = await Promise.all([getHomePage(), requestLocale()]);
  const t = ui(locale);
  const cards = hero.cards;
  preload(GROUND, { as: "image", fetchPriority: "high" });
  return (
    <section className={styles.hero} aria-labelledby="hero-title" data-hero>
      <GlassCanvas src={GROUND} />
      <div className={styles.copy}>
        <h1 className={styles.title} id="hero-title">
          <Words text={hero.title} className={styles.word} />
        </h1>
        <p className={styles.lede}>
          <Words text={hero.lede} className={styles.word} />
        </p>
        <HeroLead cta={hero.visitCta} />
        <ul className={styles.proof}>
          {hero.proof.map((text, index) => (
            <li key={text}>
              {index === 0 && <span className={styles.star} aria-hidden="true" />}
              {text}
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.brands} data-hero-brands>
        <div className={styles.brandTrack}>
          <Brands label={t.brands} />
        </div>
      </div>

      {/* Its label must sit just before the strip: `.label[data-on] + .strip`. */}
      <StripControls
        className={styles.controls}
        buttonClassName={styles.control}
        labelClassName={styles.label}
      />

      <div className={styles.strip} data-hero-strip>
        <div className={styles.track}>
          <ul className={styles.list} aria-label={hero.stripLabel}>
            {cards.map((item, index) => (
              <Card
                key={item.id}
                item={item}
                load={index === 0 ? "first" : index < 4 ? "eager" : "late"}
              />
            ))}
          </ul>
          {/* Not inert, which would take the pointer from these cards. */}
          <ul className={styles.list} aria-hidden="true" data-copy>
            {cards.map((item) => (
              <Card key={item.id} item={item} load="late" copy />
            ))}
          </ul>
          <ul
            className={`${styles.list} ${styles.lead}`}
            aria-hidden="true"
            inert
            data-copy
            data-lead
          >
            {cards.slice(-LEAD_CARDS).map((item) => (
              <Card key={item.id} item={item} load="late" />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
