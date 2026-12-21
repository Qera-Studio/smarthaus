import { getSettings } from "../../sanity/content";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { LanguageToggle } from "../LanguageToggle";
import { WhatsAppLink } from "../WhatsAppLink";
import { AnnouncementScroller } from "./AnnouncementScroller";
import styles from "./AnnouncementBar.module.scss";

/**
 * The contact strip above the nav, from the site settings. An aside, so its
 * links sit in a landmark. The language toggle is outside the scroller, so a
 * phone always shows it.
 */
export async function AnnouncementBar() {
  const [{ contact, announcement: text }, locale] = await Promise.all([
    getSettings(),
    requestLocale(),
  ]);
  const t = ui(locale);
  return (
    <aside className={styles.bar} aria-label={t.contactBar}>
      <AnnouncementScroller>
        <ul className={styles.items}>
          <li className={styles.item}>
            <a className={styles.link} href={`tel:${contact.phoneE164}`}>
              {/* Left to right, or Arabic moves the + to the end. */}
              {text.call} <bdi dir="ltr">{contact.phoneDisplay}</bdi>
            </a>
          </li>
          <li className={styles.item}>
            <a className={styles.link} href={`mailto:${contact.email}`}>
              {text.mail} <bdi dir="ltr">{contact.email}</bdi>
            </a>
          </li>
          <li className={styles.item}>
            <WhatsAppLink number={contact.whatsapp} className={styles.link}>
              {text.whatsapp} <bdi dir="ltr">{contact.phoneDisplay}</bdi>
            </WhatsAppLink>
          </li>
        </ul>
      </AnnouncementScroller>
      {/* The other language. */}
      <LanguageToggle className={styles.toggle} />
    </aside>
  );
}
