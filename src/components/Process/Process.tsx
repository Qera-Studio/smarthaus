import { getVisitPage } from "../../sanity/content";
import { ProcessPage } from "./ProcessPage";
import styles from "./Process.module.scss";

/**
 * Full-screen sheets that pin and are covered by the next: `position: sticky`
 * in one list, no script. The h2 sits in the first sheet's step-label slot,
 * read, not shown (Shivanshu, 2026-12-15).
 */
export async function Process() {
  const { process } = await getVisitPage();
  return (
    <section
      className={styles.process}
      // A stable hook for tests and the nav's dark ground.
      data-process=""
      aria-labelledby="our-process"
    >
      <ol className={styles.sheets}>
        {process.pages.map((page, index) => (
          <ProcessPage
            key={page.id}
            page={page}
            stepLabel={process.stepLabel}
            label={
              index === 0 ? (
                <h2 className={styles.heading} id="our-process">
                  {process.heading}
                </h2>
              ) : undefined
            }
            // The intro lists the steps that follow, from lg.
            steps={index === 0 ? process.pages.slice(1) : undefined}
          />
        ))}
      </ol>
    </section>
  );
}
