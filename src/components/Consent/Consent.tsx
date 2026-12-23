import { LocaleLink as Link } from "../LocaleLink";
import { getConsentCopy } from "../../sanity/content";
import { ConsentShell } from "./ConsentShell";
import styles from "./Consent.module.scss";

type ConsentProps = {
  /** The preferences panel alone, for /cookie-preferences (see ConsentShell). */
  standalone?: boolean;
};

/**
 * Cookie consent: the banner, and the preferences panel it expands into.
 *
 * Server Component: it renders every visible node and hands them to
 * ConsentShell as named slots, so `Link` and the copy never enter the client
 * bundle. Google Analytics and Clarity load through src/lib/ga4.ts and
 * src/lib/clarity.ts, which ConsentShell applies the choice to.
 */
export async function Consent({ standalone = false }: ConsentProps) {
  const copy = await getConsentCopy();
  // Standalone the page's <h1> is above the rows; in the banner it is
  // h2 "Cookies" -> h3 "Cookie preferences" -> h4 rows. No skipped level.
  const RowHeading = standalone ? "h2" : "h4";

  // At most two instances on a page, told apart by `standalone`. A literal,
  // not useId(), because the ids are baked into the server-rendered copy.
  const idPrefix = standalone ? "consent-page" : "consent-banner";
  const ids = {
    essentialLabel: `${idPrefix}-essential-label`,
    essentialBody: `${idPrefix}-essential-body`,
    analyticsLabel: `${idPrefix}-analytics-label`,
    analyticsBody: `${idPrefix}-analytics-body`,
  };

  return (
    <ConsentShell
      copy={copy}
      standalone={standalone}
      idPrefix={idPrefix}
      intro={
        <>
          <h2 className={styles.heading}>{copy.banner.heading}</h2>
          <p className={styles.body}>{copy.banner.body}</p>
          <Link className={styles.link} href={copy.banner.linkHref}>
            {copy.banner.link}
          </Link>
        </>
      }
      panelIntro={
        <>
          {/* Standalone, the page's <h1> already says it. */}
          {!standalone && <h3 className={styles.panelHeading}>{copy.prefs.heading}</h3>}
          <p className={styles.body}>{copy.prefs.intro}</p>
        </>
      }
      essential={
        <>
          <RowHeading id={ids.essentialLabel} className={styles.rowLabel}>
            {copy.prefs.essential.label}
          </RowHeading>
          <p id={ids.essentialBody} className={styles.rowText}>
            {copy.prefs.essential.body}
          </p>
        </>
      }
      analytics={
        <>
          <RowHeading id={ids.analyticsLabel} className={styles.rowLabel}>
            {copy.prefs.analytics.label}
          </RowHeading>
          {/*
            Three paragraphs, never merged: the middle one, the Clarity
            session-recording disclosure, must not be buried.
          */}
          <p id={ids.analyticsBody} className={styles.rowText}>
            {copy.prefs.analytics.body}
          </p>
          <p className={styles.disclosure}>{copy.prefs.analytics.clarity}</p>
          <p className={styles.rowMeta}>{copy.prefs.analytics.retention}</p>
        </>
      }
      withdraw={<p className={styles.withdraw}>{copy.prefs.withdraw}</p>}
    />
  );
}
