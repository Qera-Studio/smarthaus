import { Button } from "../Button";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { getPricingPage } from "../../sanity/content";
import styles from "./PricingTiers.module.scss";

/** "AED 16,000": whole dirhams, the form the package deck prints. */
export const formatPrice = (aed: number) =>
  new Intl.NumberFormat("en-AE", {
    style: "currency",
    currency: "AED",
    maximumFractionDigits: 0,
  }).format(aed);

/**
 * Lines a card shows; the rest are counted, and the comparison table lists
 * them all (Shivanshu, 2026-12-12: a summary and the top five or six). Luxe
 * listed 17, and the cards share their rows, so every card was Luxe's height.
 * The top are the first in the document's order, which an editor sets.
 */
export const CARD_LINES = 6;

/**
 * The four package cards, as one row.
 *
 * Rendered in two places: under the homepage pricing section's h2, and under
 * the /packages page's h1. The package name's heading level is therefore a prop,
 * so that neither surface skips a level in its outline. Two values only; a
 * free string would let a caller do exactly that.
 *
 * Content is the pricing document in Sanity, from the package deck that is
 * the source for every package, device count and price (Shivanshu,
 * 2026-11-19). Prices are shown from that date; until then the site disclosed
 * none (2026-11-04).
 */
export async function PricingTiers({
  headingLevel,
  home = false,
}: {
  headingLevel: "h2" | "h3";
  /**
   * The homepage's cards: no button, since it had eight site-visit buttons
   * (2026-12-12); no price, which only /packages' cards show; and their text
   * at the start, as every section there sets it, where /packages keeps them
   * centred (Shivanshu, 2026-12-19, checklist 146 and 147). The section's own
   * button goes to /packages.
   */
  home?: boolean;
}) {
  const [{ tiers, tierCta, includes, priceLabel }, locale] = await Promise.all([
    getPricingPage(),
    requestLocale(),
  ]);
  const t = ui(locale);
  const Heading = headingLevel;

  return (
    <ul className={home ? `${styles.tiers} ${styles.home}` : styles.tiers}>
      {tiers.map((tier) => (
        // data-ground on the two dark cards only, brown-950 and the standards
        // ground, where the default brown-900 cursor dot is invisible. See globals.scss. It
        // inherits, so it cannot go on the list.
        <li
          key={tier.id}
          className={styles.tier}
          // Does nothing on /packages: only the homepage mounts ScrollReveal.
          data-reveal=""
          data-tone={tier.tone}
          {...(tier.tone === "dark" || tier.tone === "image" ? { "data-ground": "dark" } : {})}
        >
          <Heading className={styles.tierName}>{tier.name}</Heading>
          <p className={styles.tierTagline}>{tier.tagline}</p>
          <p className={styles.tierDescription}>{tier.description}</p>
          {!home && (
            <p className={styles.price}>
              <span className={styles.priceLabel}>{priceLabel}</span>{" "}
              <span className={styles.priceAmount}>{formatPrice(tier.price)}</span>
            </p>
          )}

          {!home && (
            <div className={styles.tierCta}>
              {/* Every package goes to the same form: the enquiry is the only
                  conversion event on the site, and a package is not a checkout. */}
              <Button href="/contact" variant={tier.ctaVariant}>
                {tierCta}
              </Button>
            </div>
          )}

          <p className={styles.includesLabel}>
            {tier.name} {includes}
          </p>
          <ul className={styles.includes}>
            {tier.includes.slice(0, CARD_LINES).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {tier.includes.length > CARD_LINES && (
            <p className={styles.more}>{t.moreIncludes(tier.includes.length - CARD_LINES)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
