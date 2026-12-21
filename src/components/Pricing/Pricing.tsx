import { getHomePage } from "../../sanity/content";
import { Button } from "../Button";
import { PricingTiers } from "../PricingTiers";
import { Words } from "../Words";
import styles from "./Pricing.module.scss";

/**
 * The four packages, between the care packages and the contact card.
 *
 * The page reads what keeping a system running takes, then what one costs,
 * then how to reach us. Ravi wants a fixed price and James &
 * Emma are comparing five vendors: both need a number before they will write
 * to anyone, and until this section existed the only money on the homepage was
 * Care's two maintenance figures.
 *
 * Each card carries its package's devices. The device table lives on
 * /packages, which is where the button under the cards goes. The cards
 * themselves are PricingTiers, shared with that page; their content is the
 * pricing document in Sanity, from the package deck (2026-11-19).
 *
 * The section sits on the page's own light canvas. It shipped dark
 * first and, directly under the dark Process rail it then followed, the two
 * read as one long tunnel rather than as two sections. Only the Luxe card is
 * dark now.
 *
 * No structured data: a starting price is not an offer a crawler should
 * quote as one, since the final price follows the site visit. The unit suite
 * asserts the absence.
 */

export async function Pricing() {
  const { pricing } = await getHomePage();
  return (
    // data-pricing is the stable hook for e2e: the module's class names are
    // hashed at build time. Same reason Process carries data-process.
    //
    // data-ground is not on the section: it inherits, so it would claim the
    // light ground is dark and flip the cursor everywhere. PricingTiers puts it
    // on the one card that paints dark.
    <section className={styles.pricing} aria-labelledby="pricing" data-pricing>
      <div className={styles.intro}>
        <h2 className={styles.heading} id="pricing" data-reveal="" data-reveal-words="">
          <Words text={pricing.heading} />
        </h2>
        <p className={styles.standfirst} data-reveal="">
          {pricing.standfirst}
        </p>
      </div>

      <PricingTiers headingLevel="h3" />

      <div className={styles.compare} data-reveal="">
        <Button href="/packages">{pricing.compareCta}</Button>
      </div>
    </section>
  );
}
