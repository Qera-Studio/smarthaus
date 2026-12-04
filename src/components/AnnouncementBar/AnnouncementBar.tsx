import { getSettings } from "../../sanity/content";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { WhatsAppLink } from "../WhatsAppLink";
import { AnnouncementScroller } from "./AnnouncementScroller";
import styles from "./AnnouncementBar.module.scss";

/**
 * The strip above the nav, on every page: phone, email and WhatsApp, from
 * the site settings in Sanity, so it cannot disagree with the footer.
 *
 * One row on a wide screen. Below md it is one item at a time, swiped or
 * stepped with the arrows (AnnouncementScroller). An aside, so the links sit
 * in a landmark like everything else on the page.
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
              {text.call} {contact.phoneDisplay}
            </a>
          </li>
          <li className={styles.item}>
            <a className={styles.link} href={`mailto:${contact.email}`}>
              {text.mail} {contact.email}
            </a>
          </li>
          <li className={styles.item}>
            <WhatsAppLink number={contact.whatsapp} className={styles.link}>
              {text.whatsapp} {contact.phoneDisplay}
            </WhatsAppLink>
          </li>
        </ul>
      </AnnouncementScroller>
    </aside>
  );
}
