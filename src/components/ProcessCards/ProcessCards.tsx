import { altFor } from "../../lib/picture-alt";
import { requestLocale } from "../../lib/request-locale";
import { getHomePage } from "../../sanity/content";
import { Words } from "../Words";
import { drawing as draw } from "./drawing";
import DRAWINGS from "./drawings.json";
import { ProcessMotion } from "./ProcessMotion";
import styles from "./ProcessCards.module.scss";

/**
 * The cards' drawings, one per step and in its order. Each is drawn inline
 * (drawings.json) so its parts can move (Shivanshu, 2026-12-19); the parts
 * are marked data-part, and their motion is ProcessCards.module.scss's. Their
 * alt text is in src/lib/picture-alt.ts.
 */
export const PROCESS_DRAWINGS = ["01-inspect.svg", "02-install.svg", "03-maintain.svg"] as const;

/**
 * Visit, install, maintain, one card each over its drawing, above the
 * hardware carousel (Shivanshu, 2026-12-20). They were on every solution page
 * from 2026-11-16, the same three on all eight. The six sheets further down
 * (Process) are the same job told step by step.
 */
export async function ProcessCards() {
  const [{ processCards }, locale] = await Promise.all([getHomePage(), requestLocale()]);
  const { heading, subtext, steps } = processCards;
  return (
    <section className={styles.section} aria-labelledby="process-cards">
      <div className={styles.lead}>
        <h2 className={styles.heading} id="process-cards" data-reveal="" data-reveal-words="">
          <Words text={heading} />
        </h2>
        <p className={styles.subtext} data-reveal="">
          {subtext}
        </p>
      </div>
      <ol className={styles.steps}>
        {steps.map(({ title, text }, index) => {
          const drawing = PROCESS_DRAWINGS[index]!;
          return (
            // data-motion: ProcessMotion starts its drawing once it is on
            // screen. Focusable, so a keyboard shows its line as a pointer
            // does.
            <li
              key={title}
              className={styles.step}
              data-motion=""
              data-reveal=""
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- its line shows only under a pointer or focus (Shivanshu, 2026-12-19)
              tabIndex={0}
            >
              {/* One picture to a screen reader: the drawing inside is hidden. */}
              <div className={styles.drawing} role="img" aria-label={altFor(drawing, locale)}>
                {draw(DRAWINGS[drawing])}
              </div>
              <div className={styles.stepWords}>
                {/* data-title keeps the title's place while it stands at the
                    card's foot (ProcessCards.module.scss). */}
                <h3 className={styles.stepTitle} data-title={title}>
                  <span className={styles.stepRise}>
                    <span>{title}</span>
                  </span>
                </h3>
                {/* The line once for a screen reader, which can spell out a
                    word split into letters, and once drawn. */}
                <p className={styles.stepText}>
                  <span className="visually-hidden">{text}</span>
                  <span className={styles.stepLetters} aria-hidden="true">
                    {/* Arabic's letters join, so it goes by the word. */}
                    {locale === "ar" ? (
                      <Words text={text} />
                    ) : (
                      [...text].map((letter, at) => <span key={at}>{letter}</span>)
                    )}
                  </span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <ProcessMotion />
    </section>
  );
}
