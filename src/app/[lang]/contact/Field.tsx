import { usePage } from "../../../lib/use-page";
import styles from "./page.module.scss";

/**
 * A field's error, when it has one, as its aria-describedby.
 *
 * No standing hint lines under the fields (2026-10-06, at Shivanshu's call).
 * The phone format WCAG 3.3.2 asks for upfront is in the field's label
 * instead; the message limit needs no notice, since maxLength stops the field
 * at it, and the server's error covers anything that gets past.
 */
export function describedBy(id: string, error: string | undefined) {
  return error ? `${id}-error` : undefined;
}

/**
 * A label, its control and its error, for the enquiry form and the site-visit
 * form (/visit). The styles are the contact page's, which both load.
 */
export function Field({
  id,
  label,
  error,
  optional = false,
  wide = false,
  announce = false,
  dir,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  /** Says so beside the label: nothing said which fields can be left
      empty until 2026-12-20 (Shivanshu). */
  optional?: boolean;
  /** Has a row to itself where the fields stand in two columns. */
  wide?: boolean;
  /** The error is announced as it appears, where no summary above the form
      says it (the site-visit form). */
  announce?: boolean;
  /** The phone row: its prefix and its digits are one number, read left to
      right in Arabic too. */
  dir?: "ltr" | undefined;
  children: React.ReactNode;
}) {
  const { t } = usePage();
  return (
    <div className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {optional && <span className={styles.optional}> {t.form.optional}</span>}
      </label>
      {/* The focus ring lives on this wrapper, not the input: the phone row is
          two elements that read as one control, and two rings look like a bug. */}
      <div className={styles.control} dir={dir} data-invalid={error ? "true" : undefined}>
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} className={styles.fieldError} role={announce ? "alert" : undefined}>
          {error}
        </p>
      )}
    </div>
  );
}
