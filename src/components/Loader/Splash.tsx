import { Loader } from "./Loader";
import { SplashReady } from "./SplashReady";
import styles from "./Splash.module.scss";

/**
 * The full-screen loading splash, on a visitor's first full load in a tab.
 *
 * Server-rendered as the first child of <body> so it covers the first paint,
 * but hidden unless src/lib/splash-boot.ts sets `data-splash="show"` from
 * <head>: a repeat visit never flashes it, and without JavaScript nothing could
 * take it down. That script drives everything that moves; the progress is the
 * share of readiness checks passed, hydration among them (SplashReady).
 *
 * Hidden by CSS state, never removed: it is React's node, and detaching it
 * made the reconciler throw NotFoundError. `aria-hidden`, with nothing focusable.
 */

export function Splash({ label }: { label?: string }) {
  return (
    // An id, since module classes are hashed. The script may write here before
    // hydration, hence suppressHydrationWarning.
    <div id="splash" className={styles.splash} aria-hidden="true" suppressHydrationWarning>
      <SplashReady />
      <div className={styles.centre}>
        <Loader label={label} />
      </div>

      {/* Full width, below the mark. */}
      <div className={styles.track}>
        <div className={styles.fill} />
      </div>

      {/* Parked at the bar's end: a number sliding across could not be read. */}
      <div className={styles.readout}>
        {/* Load-bearing: without it React re-renders the node the script is counting in. */}
        <span id="splash-pct" className={styles.pct} suppressHydrationWarning>
          0
        </span>
        <span aria-hidden="true">%</span>
      </div>
    </div>
  );
}
