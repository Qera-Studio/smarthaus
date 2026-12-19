import type { Metadata } from "next";
import Image from "next/image";

import { ui } from "../../../content/ui";
import { whatsappLink } from "../../../lib/contact";
import { formatHours } from "../../../lib/hours";
import { Button } from "../../../components/Button";
import { ContactForm } from "./ContactForm";
import styles from "./page.module.scss";
import { FaqSchema } from "../../../components/Faq";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { pageMetadata, seoInput, shareImage } from "../../../lib/metadata";
import { getConsentCopy, getContactPage, getSettings } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

const PATH = "/contact";

// Title and h1 share their key words (SEO System §2): what the visitor came to
// do, rather than "Contact". Both are in the Studio now; keep them in step.
export async function generateMetadata(): Promise<Metadata> {
  const { seo, locationPhoto } = await getContactPage();
  const locale = await requestLocale();
  return pageMetadata({
    ...seoInput(PATH, seo, locale),
    // Cut from the foot of the tall picture, so the card shows the villas and
    // palms and none of the skyline (Shivanshu, 2026-12-20), and says so in
    // words of its own. Both go with this picture: check them if it changes.
    ...shareImage({ ...locationPhoto, alt: ui(locale).contactCard }, 0.76),
  });
}

/**
 * The page's questions as FAQPage JSON-LD, from the same array the page
 * renders, while the page is in search. Withheld until 2026-11-19, when the
 * free visit in the first answer was confirmed: an answer engine quotes
 * structured data back with no way to check it still holds.
 */

export default async function ContactPage() {
  const [page, { contact }, { form: consent }, locale] = await Promise.all([
    getContactPage(),
    getSettings(),
    getConsentCopy(),
    requestLocale(),
  ]);
  const t = ui(locale);
  const channels = [
    {
      label: page.channels.phone,
      value: contact.phoneDisplay,
      href: `tel:${contact.phoneE164}`,
      external: false,
    },
    {
      label: page.channels.email,
      value: contact.email,
      href: `mailto:${contact.email}`,
      external: false,
    },
    {
      label: page.channels.whatsapp,
      value: contact.phoneDisplay,
      href: whatsappLink(contact.whatsapp, page.channels.whatsappMessage),
      external: true,
    },
  ];
  return (
    <>
      {page.seo.index ? (
        <>
          <JsonLd data={pageGraph(seoInput(PATH, page.seo, locale), page.updatedAt)} />
          <FaqSchema
            categories={[
              {
                id: "contact",
                title: page.faqHeading,
                entries: page.faqs.map(({ question, answer }) => ({
                  id: question,
                  question,
                  answer: [answer],
                })),
              },
            ]}
          />
        </>
      ) : null}
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>{page.title}</h1>
          <p className={styles.standfirst}>{page.standfirst}</p>
        </header>

        <section className={styles.section} aria-labelledby="book-a-visit">
          <h2 className={styles.sectionTitle} id="book-a-visit">
            {page.formHeading}
          </h2>
          <div className={styles.sectionBody}>
            <ContactForm copy={page.form} consent={consent} whatsapp={contact.whatsapp} />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="get-in-touch">
          {/* Each heading carries what belongs to it (2026-12-12): the hours
              here, the rest of the questions under FAQs. Location's address
              is in its card again (checklist 149). */}
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="get-in-touch">
              {page.channelsHeading}
            </h2>
            <p className={styles.sectionNote}>{formatHours(contact.hours, locale)}</p>
          </div>
          <ul className={styles.channels}>
            {channels.map(({ label, value, href, external }) => (
              <li key={label} className={styles.channel}>
                <span className={styles.channelLabel}>{label}</span>
                <a
                  className={styles.channelValue}
                  href={href}
                  {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {/* A number or an address, left to right in Arabic too. */}
                  <bdi dir="ltr">{value}</bdi>
                  {external && <span className="visually-hidden">{t.newTab}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="location">
          <h2 className={styles.sectionTitle} id="location">
            {page.locationHeading}
          </h2>
          {/* The photo, then the address in a dark card beside it (restored
              2026-12-19, checklist 149): the heading stands alone here. */}
          <div className={styles.location}>
            <div className={styles.locationImage}>
              {/* Served through next/image so the 1920x2560 source is re-encoded
                  to AVIF/WebP at the widths actually needed. sizes is explicit:
                  without it the largest candidate is picked at every viewport. */}
              <Image
                src={page.locationPhoto.src}
                alt={page.locationPhoto.alt}
                fill
                sizes="(min-width: 1024px) 25vw, (min-width: 768px) 45vw, 90vw"
                className={styles.locationPhoto}
              />
            </div>

            {/* data-ground: this panel paints brown-900, where the default
                brown-900 cursor dot is invisible. See globals.scss. */}
            <div className={styles.locationCard} data-ground="dark">
              <address className={styles.address}>
                {contact.addressLines.map((line) => (
                  <span key={line} className={styles.addressLine}>
                    {line}
                  </span>
                ))}
              </address>
              <a
                className={styles.outlineCta}
                href={contact.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {page.directions}
                <span className="visually-hidden">{t.newTab}</span>
              </a>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="faqs">
          <h2 className={styles.sectionTitle} id="faqs">
            {page.faqHeading}
          </h2>
          <div className={styles.faqs}>
            {page.faqs.map(({ question: q, answer: a }) => (
              // Native details/summary: keyboard operable and open without JS for
              // free, and it costs no client component. `name` makes them an
              // exclusive accordion, which browsers implement natively.
              <details key={q} className={styles.faq} name="contact-faq">
                <summary className={styles.faqQuestion}>
                  <span>{q}</span>
                  <Chevron />
                </summary>
                <p className={styles.faqAnswer}>{a}</p>
              </details>
            ))}
          </div>
          <div className={styles.faqsFoot}>
            <Button href="/faq">{t.allQuestions}</Button>
          </div>
        </section>
      </div>
    </>
  );
}

function Chevron() {
  return (
    <svg
      className={styles.faqChevron}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
