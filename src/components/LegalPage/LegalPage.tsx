import type { ReactNode } from "react";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { LegalToc } from "./LegalToc";
import type { LegalSection } from "./sections";
import styles from "./LegalPage.module.scss";

type LegalPageProps = {
  title: string;
  /** One-line statement of what the document governs, above the fold. */
  standfirst: string;
  /** The metadata strip; omitted when neither is given, as on /faq, which reuses this shell. */
  lastUpdated?: string;
  version?: string;
  sections: readonly LegalSection[];
  children: ReactNode;
};

/**
 * The shared shell for the legal pages: header, contents rail, prose. Only the
 * rail's tracking is client-side; without JS it is plain anchor links.
 */
export async function LegalPage({
  title,
  standfirst,
  lastUpdated,
  version,
  sections,
  children,
}: LegalPageProps) {
  const t = ui(await requestLocale());
  return (
    // globals.scss turns on smooth scrolling by this: module classes are hashed.
    <div className={styles.page} data-legal-page>
      <div className={styles.layout}>
        {/*
          The wrapper holds the grid column, the nav inside sticks. It spans
          both rows, or the rail's last entries were out of reach.
        */}
        <div className={styles.rail}>
          <LegalToc sections={sections} label={t.legalSections(title)} />
        </div>

        <header className={styles.header}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.standfirst}>{standfirst}</p>
          {lastUpdated || version ? (
            <dl className={styles.meta}>
              {lastUpdated ? (
                <div className={styles.metaPair}>
                  <dt className={styles.metaLabel}>{t.lastUpdated}</dt>
                  <dd className={styles.metaValue}>{lastUpdated}</dd>
                </div>
              ) : null}
              {version ? (
                <div className={styles.metaPair}>
                  <dt className={styles.metaLabel}>{t.version}</dt>
                  <dd className={styles.metaValue}>{version}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </header>

        <article className={styles.prose}>{children}</article>
      </div>
    </div>
  );
}

type LegalSectionBlockProps = {
  section: LegalSection;
  children: ReactNode;
};

/** One numbered section. The id is on the <h2>, which LegalToc tracks, not the section. */
export function LegalSectionBlock({ section, children }: LegalSectionBlockProps) {
  return (
    <section className={styles.section} aria-labelledby={section.id}>
      <h2 className={styles.sectionTitle} id={section.id}>
        {section.title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Marks an unresolved fact, so it is obvious in review and greppable in the
 * HTML. No usage may be published.
 */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <mark className={styles.placeholder} data-placeholder="true">
      {children}
    </mark>
  );
}
