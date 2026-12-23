import { getHomePage } from "../../sanity/content";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { Words } from "../Words";
import { PROTOCOLS } from "./protocols";
import styles from "./Connectivity.module.scss";

const DIR = "/landing/connectivity";

/**
 * The standards Smarthaus installs (Figma 4914:839), over Figma's ground baked
 * to a picture. No site-visit button: the homepage had eight (2026-12-12).
 */
export async function Connectivity() {
  const [{ connectivity }, locale] = await Promise.all([getHomePage(), requestLocale()]);
  const { heading, lead } = connectivity;
  return (
    <section className={styles.section} aria-labelledby="connectivity" data-ground="dark">
      <div className={styles.copy}>
        <h2 className={styles.heading} id="connectivity" data-reveal="" data-reveal-words="">
          <Words text={heading} />
        </h2>
        <p className={styles.lead} data-reveal="">
          {lead}
        </p>
      </div>

      <ul className={styles.marks} aria-label={ui(locale).protocols}>
        {PROTOCOLS.map((protocol) => (
          <li key={protocol.name} data-reveal="">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, which next/image would only wrap */}
            <img
              className={styles.mark}
              src={`${DIR}/${protocol.logo}`}
              alt={protocol.name}
              width={protocol.width}
              height={protocol.height}
              loading="lazy"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
