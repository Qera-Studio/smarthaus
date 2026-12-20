import { Loader } from "./Loader";
import { SplashReady } from "./SplashReady";
import styles from "./Splash.module.scss";

/**
 * The full-screen loading splash, on a visitor's first full load in a tab.
 *
 * ## Server-rendered, and hidden unless the boot script says otherwise
 *
 * The markup is the first child of <body> in the server HTML, so it can cover
 * the viewport from the very first paint; a client component would mount
 * after hydration, over content already on screen. But it is HIDDEN by
 * default (Splash.module.scss), and shows only while <html> carries
 * `data-splash="show"`, which src/lib/splash-boot.ts sets from <head> before
 * anything paints, and only on the first load in the tab. So a repeat visit
 * never flashes it, and a visitor without JavaScript never sees an overlay
 * that nothing could take down.
 *
 * Everything that moves is driven by that script: whether the loader shows
 * at all (`data-splash-busy`, only when the page takes longer than its grace),
 * the bar's length through `--splash-progress` on #splash, the percentage
 * through `#splash-pct`, and the exit through `data-splash` going to
 * `leaving` (the fade) and then `done`, or straight to `done` when it never
 * showed. The progress is real: the share of the checks the page is ready
 * by, one of which, hydration, SplashReady reports. This component renders no
 * script of its own.
 *
 * ## Never removed from the DOM
 *
 * The element belongs to React's tree. Detaching it from a script made
 * React's reconciler throw NotFoundError on the next render, so it is hidden
 * by CSS state instead, which takes it out of the flow, hit testing and the
 * accessibility tree alike.
 *
 * ## Accessibility
 *
 * The overlay is `aria-hidden`; nothing inside is focusable, so it cannot
 * trap the keyboard. Under prefers-reduced-motion the bar and count step to
 * each share rather than easing, and the splash still leaves when the page is
 * ready.
 */

export function Splash({ label }: { label?: string }) {
  return (
    // An id rather than a module class as the script's hook: module class
    // names are hashed at build time and the script is a string. The script
    // may have written its progress here before React hydrates, so React is
    // told not to expect the server's attributes.
    <div id="splash" className={styles.splash} aria-hidden="true" suppressHydrationWarning>
      <SplashReady />
      <div className={styles.centre}>
        <Loader label={label} />
      </div>

      {/* Full viewport width, pinned below the mark. */}
      <div className={styles.track}>
        <div className={styles.fill} />
      </div>

      {/*
        Parked at the end of the bar: a number sliding across the screen in a
        second cannot be read, so only the digits change.
      */}
      <div className={styles.readout}>
        {/*
          suppressHydrationWarning is load-bearing: the boot script is already
          counting when React hydrates, and without it React would treat the
          changed text as a mismatch and re-render this part of the tree,
          throwing away the node the script updates.
        */}
        <span id="splash-pct" className={styles.pct} suppressHydrationWarning>
          0
        </span>
        <span aria-hidden="true">%</span>
      </div>
    </div>
  );
}
