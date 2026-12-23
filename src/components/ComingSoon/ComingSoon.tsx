import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { Button } from "../Button";
import styles from "./ComingSoon.module.scss";

type ComingSoonProps = {
  /** One sentence saying what is coming to this page. No em dashes. */
  blurb: string;
};

/** An unbuilt route's placeholder: a heading, one line and a link home. Nothing links here. */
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
