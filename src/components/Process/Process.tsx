import { getHomePage } from "../../sanity/content";
import { ProcessPage } from "./ProcessPage";
import styles from "./Process.module.scss";

/**
 * The "How a job runs" stack. Server Component, no client code.
 *
 * Six full-screen sheets, one per page of `PROCESS_PAGES`. Each one pins to
 * the top of the screen when it gets there, and the next rises from the
 * bottom edge and covers it, like a sheet of paper pushed up over the last.
 * The whole effect is `position: sticky` on each sheet inside one list, so it
 * is the browser's own scrolling: no timeline, no listener, no fallback.
 *
 * Replaced the horizontal rail and its portal zoom on 2026-10-04 at
 * Shivanshu's call. The rail is kept at the git tag `archive/process-rail`.
 *
 * The section's h2 is the first sheet's label, where each step's sheet
 * carries "Step 01", and is read, not shown (Shivanshu, 2026-12-15).
 *
 * The section before this one is no longer held still under the first sheet,
 * and the first sheet no longer rises at 80% and grows to fill the screen
 * (Shivanshu, 2026-12-12). The section before scrolls away as any section
 * does, and the first sheet rises and pins at full size as every later one
 * does.
 */
export async function Process() {
  const { process } = await getHomePage();
  return (
    <section
      className={styles.process}
      // A stable hook for tests and the home page's order check. The module
      // class is hashed at build time.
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
            // The intro lists the five steps it introduces, from lg, beside
            // its copy: the half it left empty (design review, 2026-11-17).
            steps={index === 0 ? process.pages.slice(1) : undefined}
          />
        ))}
      </ol>
    </section>
  );
}
