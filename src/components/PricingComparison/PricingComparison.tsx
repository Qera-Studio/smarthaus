import { getPricingPage } from "../../sanity/content";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import type { Cell as CellValue } from "../../sanity/types";
import styles from "./PricingComparison.module.scss";

/**
 * The device table: sections and rows are native <details>, four package
 * columns, each cell a count, a tick or a rule.
 *
 * Not a <table>: <details> cannot live in a <tr>, and a table would need a
 * client island. So each cell names its package in hidden text ("Elevate: 13")
 * and the header row is hidden from AT. All four packages fit every screen
 * (Shivanshu, 2026-12-20). No structured data; the unit suite asserts it.
 */
export async function PricingComparison() {
  const [{ tiers, comparison, compareHeading }, locale] = await Promise.all([
    getPricingPage(),
    requestLocale(),
  ]);
  const t = ui(locale);
  return (
    // A stable hook for e2e: module class names are hashed.
    <section className={styles.comparison} aria-labelledby="compare" data-pricing-comparison>
      <h2 className={styles.heading} id="compare">
        {compareHeading}
      </h2>

      <div className={styles.table}>
        {/* Visual only: each cell names its own column for AT. */}
        <div className={styles.head} aria-hidden="true">
          <div className={styles.headFeature}>{t.feature}</div>
          {tiers.map((tier) => (
            <div key={tier.id} className={styles.headTier}>
              {tier.name}
            </div>
          ))}
        </div>

        {comparison.map((section) => (
          // Open by default: the page is the comparison.
          <details key={section.id} className={styles.section} open>
            <summary className={styles.sectionSummary}>
              <h3 className={styles.sectionTitle}>{section.title}</h3>
              <ChevronDown className={styles.sectionChevron} />
            </summary>

            <div className={styles.rows}>
              {section.rows.map((row) => (
                <div key={row.id} className={styles.row}>
                  {/* The name and, on open, the description. */}
                  <div className={styles.featureCell}>
                    <details className={styles.feature}>
                      <summary className={styles.featureSummary}>
                        <ChevronRight className={styles.featureChevron} />
                        <span className={styles.featureName}>{row.feature}</span>
                      </summary>
                      <p className={styles.description}>{row.description}</p>
                    </details>
                  </div>

                  {row.values.map((value, i) => (
                    <Cell key={tiers[i]?.id ?? i} tier={tiers[i]?.name} value={value} t={t} />
                  ))}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

/**
 * One cell, two elements, for main-thread time across some 240 cells: the mark
 * is the wrapper's ::before (data-value), the words a hidden label.
 */
function Cell({
  tier,
  value,
  t,
}: {
  tier: string | undefined;
  value: CellValue;
  t: Pick<ReturnType<typeof ui>, "included" | "notIncluded">;
}) {
  const mark = value.note ? undefined : value.included ? "yes" : "no";
  const words = value.note ? "" : value.included ? t.included : t.notIncluded;
  return (
    <div className={styles.cell} data-value={mark}>
      <span className="visually-hidden">
        {tier}: {words}
      </span>
      {value.note ?? null}
    </div>
  );
}

/** The FAQ accordion's chevron. Points down; rotates on open. */
function ChevronDown({ className }: { className: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Points right beside a label; rotates to down on open, as a disclosure. */
function ChevronRight({ className }: { className: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
