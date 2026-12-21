import { getHomePage } from "../../sanity/content";
import { Button } from "../Button";
import { PricingTiers } from "../PricingTiers";
import { Words } from "../Words";
import styles from "./Pricing.module.scss";

/**
 * The homepage's four packages (PricingTiers, shared with /packages, where the
 * button under them goes). On the light canvas, so it does not merge with the
 * dark sections around it. No structured data: a starting price is not an
 * offer, since the price follows the visit; the unit suite asserts it.
 */

export async function Pricing() {
  const { pricing } = await getHomePage();
  return (
    // data-pricing is e2e's hook: module classes are hashed. data-ground
    // inherits, so it goes on the dark cards (PricingTiers), not here.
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
