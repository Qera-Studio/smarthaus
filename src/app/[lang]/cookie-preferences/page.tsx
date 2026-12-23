import type { Metadata } from "next";
import { Consent } from "../../../components/Consent";
import styles from "./page.module.scss";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getConsentCopy } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/cookie-preferences";

// Noindex while the consent copy awaits counsel, reviewed with /privacy and
// /terms as ONE review (consent-content-deck.md). TO PUBLISH: turn on "Show in
// search" for all three in one sitting once counsel has reviewed them.
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getConsentCopy();
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

/**
 * The permanent home of the cookie controls, so withdrawal is as easy as consent
 * (Legal System §6): the banner shows once, and the footer links here from every
 * page. The SAME component the banner expands into, so the controls exist once.
 */
export default async function CookiePreferencesPage() {
  const { pageTitle } = await getConsentCopy();
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{pageTitle}</h1>
      </header>

      {/* `standalone`: the panel in flow, with no banner and nothing to dismiss. */}
      <Consent standalone />
    </div>
  );
}
