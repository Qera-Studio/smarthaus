import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { Button } from "../Button";
import styles from "./ComingSoon.module.scss";

type ComingSoonProps = {
  /**
   * The line under the heading. One sentence, specific to the page — CLAUDE.md's
   * voice rule is "specific, not vague", so each route says what is actually
   * coming rather than sharing one generic placeholder.
   *
   * No em dashes: the legal-page suite asserts none appear in visible copy, and
   * the same house rule applies here.
   */
  blurb: string;
};

/**
 * The placeholder every unbuilt route renders: a heading, one line of copy and
 * one CTA home, centred as the 404 is. Plain type since the particle text came
 * off these pages (Shivanshu, 2026-12-12); nothing on the site links here, so
 * only a typed or old address reaches one.
 */
export async function ComingSoon({ blurb }: ComingSoonProps) {
  const t = ui(await requestLocale());
  return (
    <section className={styles.page}>
      <h1 className={styles.title}>{t.comingSoon}</h1>

      <p className={styles.body}>{blurb}</p>

      {/* The wrapper owns the spacing, not the button: see Button.tsx. */}
      <div className={styles.ctaRow}>
        <Button href="/">{t.backHome}</Button>
      </div>
    </section>
  );
}
