"use client";

import { Button } from "../../components/Button";
import { FALLBACK_CONTACT as C, whatsappLink } from "../../lib/contact";
import { usePage } from "../../lib/use-page";
import styles from "./error.module.scss";

/**
 * What a visitor sees when a page fails to render. Security System §15: nothing
 * from the error but its digest, which matches this screen to the server's log
 * line (src/instrumentation.ts). The contact channels, since a visitor meeting
 * an error was usually trying to reach us. `retry` is Next 16's reset.
 */
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { t } = usePage();
  return (
    <section className={styles.page} aria-labelledby="error-title">
      <h1 id="error-title" className={styles.title}>
        {t.errorTitle}
      </h1>
      <p className={styles.body}>{t.errorBody}</p>

      <div className={styles.ctaRow}>
        <Button onClick={() => retry()}>{t.tryAgain}</Button>
      </div>

      <ul className={styles.channels}>
        <li>
          <a href={`tel:${C.phoneE164}`} dir="ltr">
            {C.phoneDisplay}
          </a>
        </li>
        <li>
          <a
            href={whatsappLink(C.whatsapp, t.errorMessage)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.whatsapp}
            <span className="visually-hidden">{t.newTab}</span>
          </a>
        </li>
        <li>
          <a href={`mailto:${C.email}`}>{C.email}</a>
        </li>
      </ul>

      {error.digest ? (
        <p className={styles.reference}>
          {t.reference}: <bdi dir="ltr">{error.digest}</bdi>
        </p>
      ) : null}
    </section>
  );
}
