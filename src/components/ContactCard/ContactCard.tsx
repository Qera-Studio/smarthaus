import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { Button } from "../Button";
import { Words } from "../Words";
import styles from "./ContactCard.module.scss";

/**
 * The card above the footer on the homepage, /about and every solution page
 * (Shivanshu, 2026-12-21, his Figma 5221:550): a title, a line, and the two
 * ways to reach us, in place of the short enquiry form that stood here.
 * "Book a site visit" always goes to /visit and "Contact us" to /contact,
 * which keep the forms.
 */
export async function ContactCard({ title, text }: { title: string; text: string }) {
  const t = ui(await requestLocale());
  return (
    <section className={styles.card} aria-labelledby="contact-card" data-contact-card="">
      <div>
        <h2 className={styles.heading} id="contact-card" data-reveal="" data-reveal-words="">
          <Words text={title} />
        </h2>
        <p className={styles.text} data-reveal="">
          {text}
        </p>
      </div>
      <div className={styles.actions}>
        <Button href="/visit" variant="outline" size="xs">
          {t.bookVisit}
        </Button>
        <Button href="/contact" size="xs">
          {t.chat.links["/contact"]}
        </Button>
      </div>
    </section>
  );
}
