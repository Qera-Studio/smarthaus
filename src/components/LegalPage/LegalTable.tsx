import type { ReactNode } from "react";
import { ui } from "../../content/ui";
import type { Locale } from "../../lib/locale";
import styles from "./LegalPage.module.scss";

/**
 * A table that scrolls itself, never the page. The wrapper is a focusable,
 * named group: a scroll region with nothing focusable cannot be scrolled by
 * keyboard (WCAG 2.1.1, axe's scrollable-region-focusable). The lint rule that
 * objects cannot see overflow, so axe wins; if the tables stop overflowing,
 * remove the tabIndex and the disable together.
 */
export function LegalTable({
  children,
  caption,
  locale = "en",
}: {
  children: ReactNode;
  caption?: string;
  locale?: Locale;
}) {
  const t = ui(locale);
  return (
    <div
      className={styles.tableWrap}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- required by axe scrollable-region-focusable; see the note above
      tabIndex={0}
      role="group"
      aria-label={caption ? t.scrollableNamed(caption) : t.scrollableTable}
    >
      <table className={styles.table}>
        {/* For screen readers; the heading above names it for sighted readers. */}
        {caption ? <caption className="visually-hidden">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

/** A two-column key/value table; row headers, so each value is read with its label. */
export function LegalDefTable({
  rows,
  caption,
}: {
  rows: readonly { label: string; value: ReactNode }[];
  caption: string;
}) {
  return (
    <LegalTable caption={caption}>
      <tbody>
        {rows.map(({ label, value }) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </LegalTable>
  );
}
