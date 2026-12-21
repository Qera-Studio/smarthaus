import { Button } from "../Button";
import styles from "./ClosingCta.module.scss";

type ClosingCtaProps = {
  /** The question, as a heading. */
  heading: string;
  /** One or two sentences under it. */
  body: string;
  href: string;
  label: string;
  /** A second, quieter action, for a genuinely different question only. */
  secondary?: { href: string; label: string };
};

/**
 * A page's closing prompt: heading, a line of copy, one button. One action by
 * default, since a second splits the attention of a reader deciding. The h2 is
 * fixed, so no caller can skip a heading level.
 */
export function ClosingCta({ heading, body, href, label, secondary }: ClosingCtaProps) {
  return (
    <section className={styles.closing}>
      <h2 className={styles.heading}>{heading}</h2>
      <p className={styles.body}>{body}</p>
      {/* The wrapper owns the spacing, not the button. */}
      <div className={styles.ctaRow}>
        <Button href={href}>{label}</Button>
        {secondary ? (
          <Button href={secondary.href} variant="outline">
            {secondary.label}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
