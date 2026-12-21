import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Loader } from "../../../components/Loader";
import styles from "./page.module.scss";

/**
 * A harness for tuning the loader: its 2s production cycle is too quick to
 * judge the sequencing by eye. `notFound()` in production keeps it unreachable
 * there while `next build` still typechecks it; noindex covers the dev server.
 */

export const metadata: Metadata = {
  title: "Loader preview",
  robots: { index: false, follow: false },
};

/**
 * Cycle durations side by side, in seconds. The last passes none, so it runs at
 * the stylesheet's --loader-cycle and cannot drift from production.
 */
const SPEEDS = [
  { label: "10s — slow enough to inspect each step", seconds: 10 },
  { label: "4s — sequencing still readable", seconds: 4 },
  { label: "Production default (2s)", seconds: undefined },
] as const;

export default function LoaderPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Loader preview</h1>
      <p className={styles.blurb}>
        The dome mark drawing itself on, then being swallowed into its own tips. Centre strand
        first, then the inner pair together, then the outer pair. Development only — this route
        returns 404 in production.
      </p>

      <section className={styles.row}>
        {SPEEDS.map(({ label, seconds }) => (
          <figure key={label} className={styles.cell}>
            <div className={styles.stage}>
              <Loader size={140} {...(seconds ? { cycleSeconds: seconds } : {})} />
            </div>
            <figcaption className={styles.caption}>{label}</figcaption>
          </figure>
        ))}
      </section>

      {/* Size sweep at 4s: whether the thinnest strands still read as the mark shrinks. */}
      <section className={styles.row}>
        {[32, 48, 64, 96].map((size) => (
          <figure key={size} className={styles.cell}>
            <div className={styles.stage}>
              <Loader size={size} cycleSeconds={4} />
            </div>
            <figcaption className={styles.caption}>{size}px at 4s</figcaption>
          </figure>
        ))}
      </section>

      <section className={styles.row}>
        <figure className={styles.cell}>
          <div className={`${styles.stage} ${styles.inverse}`}>
            <Loader size={140} cycleSeconds={10} />
          </div>
          <figcaption className={styles.caption}>On ink, 10s — checks currentColor</figcaption>
        </figure>
      </section>
    </main>
  );
}
