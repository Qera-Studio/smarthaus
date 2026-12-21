import { altFor } from "../../lib/picture-alt";
import { requestLocale } from "../../lib/request-locale";
import { getHomePage } from "../../sanity/content";
import { LocaleLink } from "../LocaleLink";
import styles from "./Bento.module.scss";

/** The two drawings, files and not markup: each is hundreds of elements, and the homepage is near its budget (e2e/dom-budget.spec.ts). */
export const BENTO_DRAWINGS = ["privacy.svg", "encrypted-link.svg"] as const;

/**
 * Six cards under the hardware (Shivanshu, 2026-12-21): privacy, one team, the
 * response time, the SIRA licence, no lock-in and the demo. Words in the
 * homepage document; the grounds, the drawings and the emblem are code's.
 *
 * The section's own heading is read and not shown: the design has none. A
 * figure is drawn and hidden, and its card's title says it in words.
 */
export async function Bento() {
  const [{ bento }, locale] = await Promise.all([getHomePage(), requestLocale()]);
  const { heading, privacy, team, response, licence, lockIn, demo } = bento;
  return (
    <section aria-labelledby="bento">
      <h2 className="visually-hidden" id="bento">
        {heading}
      </h2>
      <ul className={styles.grid}>
        <li className={`${styles.card} ${styles.privacy}`} data-reveal="">
          <div className={styles.copy}>
            <h3 className={styles.title}>{privacy.title}</h3>
            <p className={styles.text}>{privacy.text}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG, which next/image would only wrap */}
          <img
            className={styles.villa}
            src="/bento/privacy.svg"
            alt={altFor("privacy.svg", locale)}
            width={480}
            height={440}
            loading="lazy"
          />
        </li>
        <li className={`${styles.card} ${styles.narrow}`} data-ground="dark" data-reveal="">
          <h3>
            <span className="visually-hidden">{team.title}</span>
            <span className={styles.figures} aria-hidden="true">
              <span className={styles.figure}>{team.figure}</span>
              <span className={styles.word}>{team.word}</span>
            </span>
          </h3>
          <p className={styles.text}>{team.text}</p>
        </li>
        <li className={`${styles.card} ${styles.narrow}`} data-ground="dark" data-reveal="">
          <h3>
            <span className="visually-hidden">{response.title}</span>
            <span className={styles.figures} aria-hidden="true">
              <span className={styles.figure}>{response.figure}</span>
            </span>
          </h3>
          <p className={styles.text}>{response.text}</p>
        </li>
        <li className={`${styles.card} ${styles.licence}`} data-ground="dark" data-reveal="">
          <h3 className={styles.title}>{licence.title}</h3>
          <p className={styles.text}>{licence.text}</p>
        </li>
        <li className={`${styles.card} ${styles.lockIn}`} data-reveal="">
          <h3 className={styles.title}>{lockIn.title}</h3>
          {/* eslint-disable-next-line @next/next/no-img-element -- as the villa */}
          <img
            className={styles.lock}
            src="/bento/encrypted-link.svg"
            alt={altFor("encrypted-link.svg", locale)}
            width={640}
            height={250}
            loading="lazy"
          />
        </li>
        <li className={`${styles.card} ${styles.demo}`} data-reveal="">
          <LocaleLink className={styles.cta} href="/visit">
            {demo.cta}
          </LocaleLink>
          <h3 className={styles.title}>{demo.title}</h3>
          <p className={styles.text}>{demo.text}</p>
        </li>
      </ul>
    </section>
  );
}
