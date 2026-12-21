import { usePage } from "../../../lib/use-page";
import type { VisitField } from "../../../lib/visit-fields";
import styles from "./page.module.scss";

export type SummarySection = {
  /** The step's number, from 1. */
  step: number;
  /** Not shown: it says which step an Edit goes back to. */
  name: string;
  /** The address is one answer of four fields. */
  rows: { field: VisitField | "address"; label: string; value: string }[];
};

/** Typed left to right in Arabic too: a number and an address are. */
const LATIN: readonly SummarySection["rows"][number]["field"][] = ["phone", "email"];

/**
 * The visitor's answers so far. Beside the card from lg; below it a closed row
 * above the card, from the second step on, so nothing a visitor is typing in
 * or tapping moves down the screen as the list fills.
 */
export function Summary({
  sections,
  step,
  reached,
  onEdit,
}: {
  sections: SummarySection[];
  step: number;
  /** The furthest step shown: every one before it is finished. */
  reached: number;
  /** Goes back to a step; absent once the visit is asked for. */
  onEdit?: ((step: number) => void) | undefined;
}) {
  const { t } = usePage();
  const v = t.visit;
  if (sections.length === 0) return null;

  const list = (
    <ol className={styles.sections}>
      {sections.map(({ step: n, name, rows }) => (
        <li key={n} className={styles.section}>
          <dl className={styles.rows}>
            {rows.map(({ field, label, value }) => (
              <div key={field} className={styles.row}>
                <dt>{label}</dt>
                <dd>
                  <bdi dir={LATIN.includes(field) ? "ltr" : undefined}>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          {onEdit && n !== step && (
            <button type="button" className={styles.textButton} onClick={() => onEdit(n)}>
              {v.edit}
              <span className="visually-hidden"> {name}</span>
            </button>
          )}
        </li>
      ))}
    </ol>
  );

  return (
    <section
      className={styles.summary}
      aria-label={v.soFar}
      data-clarity-mask="true"
      data-started={reached > 1 || undefined}
    >
      <details className={styles.folded}>
        <summary>{v.details(sections.reduce((n, { rows }) => n + rows.length, 0))}</summary>
        {list}
      </details>
      <div className={styles.beside}>{list}</div>
    </section>
  );
}
