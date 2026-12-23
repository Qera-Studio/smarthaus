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
 * Lines a card shows, first in the document's order; the rest are counted and
 * the comparison table lists them (Shivanshu, 2026-12-12).
 */
export const CARD_LINES = 6;

/**
 * The four package cards, on the homepage and /packages, so the heading level
 * is a prop of two values. No card has a button (Shivanshu, 2026-12-19).
 * Content is the pricing document in Sanity, from the package deck.
 */
export async function PricingTiers({
  headingLevel,
  prices = false,
}: {
  headingLevel: "h2" | "h3";
  /** Starting prices: /packages only, never the homepage (Shivanshu, 2026-12-19). */
  prices?: boolean;
}) {
  const [{ tiers, includes, priceLabel }, locale] = await Promise.all([
    getPricingPage(),
    requestLocale(),
  ]);
  const t = ui(locale);
  const Heading = headingLevel;

  return (
    <ul className={styles.tiers} data-prices={prices || undefined}>
      {tiers.map((tier) => (
        // data-ground on the dark cards only, where the default cursor dot is
        // invisible (globals.scss). It inherits, so not on the list.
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
          {prices && (
            <p className={styles.price}>
              <span className={styles.priceLabel}>{priceLabel}</span>{" "}
              <span className={styles.priceAmount}>{formatPrice(tier.price)}</span>
            </p>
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
