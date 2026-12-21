import { getHomePage } from "../../sanity/content";
import { Words } from "../Words";
import styles from "./Care.module.scss";

/**
 * The annual maintenance section. Premium Care's six-hour response is
 * confirmed (Shivanshu, 2026-09-28); the FAQ's "support-response" answer says
 * the same, so change both together. No prices, at the client's request.
 */

export async function Care() {
  const { care } = await getHomePage();
  return (
    <section className={styles.care} aria-labelledby="care">
      <div className={styles.lead}>
        <h2 className={styles.leadHeading} data-reveal="" data-reveal-words="">
          <Words text={care.heading} />
        </h2>
        <p className={styles.leadBody} data-reveal="">
          {care.lead}
        </p>
      </div>

      <div className={styles.offer}>
        <h3 className={styles.title} id="care" data-reveal="" data-reveal-words="">
          <Words text={care.packagesHeading} />
        </h3>

        <ul className={styles.packages}>
          {care.packages.map((pkg) => (
            // The dark card needs the light cursor and focus ring.
            <li
              key={pkg.name}
              className={styles.package}
              data-reveal=""
              data-tone={pkg.tone}
              {...(pkg.tone === "dark" ? { "data-ground": "dark" } : {})}
            >
              <h4 className={styles.packageName}>{pkg.name}</h4>
              <p className={styles.packageDescription}>{pkg.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
