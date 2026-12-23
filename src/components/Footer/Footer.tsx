import { LocaleLink as Link } from "../LocaleLink";

import { PREFERENCES_ROUTE } from "../../lib/consent";
import { ui } from "../../content/ui";
import { formatHours } from "../../lib/hours";
import { requestLocale } from "../../lib/request-locale";
import type { NavLink as NavLinkData } from "../../lib/nav-links";
import { getSettings } from "../../sanity/content";
import { PreferencesLink } from "../Consent";
import { solutionLinks } from "../Nav/Nav";
import { NavLink } from "../Nav/NavLink";
import { RollingText } from "../RollingText";
import { LanguageToggle } from "../LanguageToggle";
import { Logo } from "../Logo";
import { WhatsAppLink } from "../WhatsAppLink";
import { ASSISTANTS, MARK_BOX, askHref } from "./ask-ai";
import { SOCIAL_ICONS } from "./socials";
import styles from "./Footer.module.scss";
import { version } from "../../../package.json";

/**
 * The site footer, the contentinfo landmark. From lg it fills the viewport and
 * only the spacer between its halves flexes.
 */
export async function Footer() {
  const {
    contact,
    footer: text,
    pageLinks,
    legalLinks,
    socials,
    solutionsMenu,
  } = await getSettings();
  const locale = await requestLocale();
  const t = ui(locale);
  return (
    // data-ground: the default cursor dot is invisible on brown-950 (globals.scss).
    <footer className={styles.footer} data-ground="dark">
      <div className={styles.top}>
        <div className={styles.left}>
          <div className={styles.brand}>
            {/* Prefetched only on intent, as the nav's logo (Nav.tsx). */}
            <Link href="/" prefetchOnIntent aria-label={t.logoHome}>
              {/* Sized in the SCSS: the reset's `block-size: auto` beats a height attribute. */}
              <Logo variant="mark" className={styles.brandMark} />
            </Link>
            <p className={styles.tagline}>{text.tagline}</p>
            <p className={styles.brandParent}>
              <a
                className={styles.brandParentLink}
                href={text.parentHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                {/* No RollingText: its one unwrappable row overflowed a 320px screen. */}
                {text.parent}
                <span className="visually-hidden">{t.newTab}</span>
              </a>
            </p>
          </div>

          <div className={styles.newsletter}>
            <p className={styles.newsletterTitle}>{text.newsletterTitle}</p>
            <p className={styles.newsletterSubtitle}>{text.newsletterSubtitle}</p>

            {/*
              Disabled on purpose: with no list, subscribe action or unsubscribe
              route, a field that took an address would be a dark pattern and a
              consent-record problem under UAE PDPL. To go live: a Server Action
              with Zod and a honeypot, a list, an unsubscribe route and a
              privacy-policy row.
            */}
            <div className={styles.field} data-disabled>
              {/* A real label: the placeholder is 2.08:1, too faint to be the name. */}
              <label htmlFor="footer-email" className="visually-hidden">
                {t.emailAddress}
              </label>
              <input
                id="footer-email"
                className={styles.input}
                type="email"
                dir="ltr"
                name="email"
                autoComplete="email"
                placeholder={text.newsletterPlaceholder}
                aria-describedby="footer-email-note"
                disabled
              />
              <button type="button" className={styles.submit} disabled>
                {text.newsletterSubmit}
              </button>
            </div>
            <p id="footer-email-note" className={styles.newsletterNote}>
              {text.newsletterNote}
            </p>
          </div>

          <div className={styles.contact}>
            <h2 className={styles.contactTitle}>{text.contactTitle}</h2>
            <ul className={styles.contactList}>
              <li>
                {/* dir isolates the number left to right in Arabic too. */}
                <a className={styles.contactItem} href={`tel:${contact.phoneE164}`} dir="ltr">
                  <RollingText>{contact.phoneDisplay}</RollingText>
                </a>
              </li>
              <li>
                <a className={styles.contactItem} href={`mailto:${contact.email}`} dir="ltr">
                  <RollingText>{contact.email}</RollingText>
                </a>
              </li>
              <li className={styles.contactItem}>{contact.locality}</li>
              <li className={styles.contactItem}>{formatHours(contact.hours, locale)}</li>
            </ul>

            <ul className={styles.socials}>
              {socials.map(({ id, label, href }) => {
                const icon = SOCIAL_ICONS[id];
                const glyph = (
                  <svg
                    className={styles.chipIcon}
                    viewBox={icon.viewBox ?? "0 0 24 24"}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d={icon.path} />
                  </svg>
                );
                return (
                  <li key={id}>
                    {id === "whatsapp" ? (
                      <WhatsAppLink number={contact.whatsapp} className={styles.chip} label={label}>
                        {glyph}
                      </WhatsAppLink>
                    ) : (
                      <a
                        className={styles.chip}
                        href={href}
                        aria-label={label + t.newTab}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {glyph}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* One nav with two labelled lists: fewer landmarks in the rotor. */}
        <nav className={styles.right} aria-label={t.footer}>
          <LinkColumn id="footer-pages" title={text.pagesTitle} links={pageLinks} />
          {/* The nav's solutions, each to its own page. */}
          <LinkColumn
            id="footer-install"
            title={text.installTitle}
            links={solutionLinks(solutionsMenu).items}
          />
        </nav>

        {/* Ask your AI (ask-ai.ts); ConsentShell hears a press by data-ai-ask.
            Left out while the settings lack its words. */}
        {text.askTitle && text.askQuestion && (
          <div className={styles.ask}>
            {/* The contact heading's size, as it sits beside it. */}
            <h2 className={styles.contactTitle} id="footer-ask">
              {text.askTitle}
            </h2>
            <ul className={styles.socials} aria-labelledby="footer-ask">
              {ASSISTANTS.map((assistant) => (
                <li key={assistant.id}>
                  <a
                    className={styles.chip}
                    href={askHref(assistant, text.askQuestion)}
                    aria-label={assistant.name + t.newTab}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-ai-ask={assistant.id}
                  >
                    {/* One colour, the link's own: the mark carries none. */}
                    <svg
                      className={styles.chipIcon}
                      viewBox={MARK_BOX}
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d={assistant.path} fillRule={assistant.evenOdd && "evenodd"} />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* The flexible gap. */}
      <div className={styles.spacer} aria-hidden="true" />

      <div className={styles.bottom}>
        <div className={styles.legal}>
          {/* The year is the Studio's: getFullYear() would pin it to build time. */}
          <p className={styles.copyright}>{text.copyright}</p>

          <div className={styles.links}>
            <nav aria-label={t.legal}>
              <ul className={styles.legalLinks}>
                {legalLinks.map(({ href, label }) => (
                  <li key={href}>
                    {/* Cookie preferences opens the panel in place; href is the no-JS fallback. */}
                    {href === PREFERENCES_ROUTE ? (
                      <PreferencesLink className={styles.legalLink}>
                        <RollingText>{label}</RollingText>
                      </PreferencesLink>
                    ) : (
                      <NavLink className={styles.legalLink} href={href}>
                        <RollingText>{label}</RollingText>
                      </NavLink>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
            {/* The release that is live, as package.json numbers it (Shivanshu, 2026-12-23). */}
            <p>
              {t.version} {version}
            </p>
          </div>

          <div className={styles.end}>
            {/* The other language, as in the contact bar. */}
            <LanguageToggle className={styles.toggle} />
            <p className={styles.credit}>
              <a
                className={styles.creditLink}
                href={text.creditHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                <RollingText>{text.credit}</RollingText>
                <span className="visually-hidden">{t.newTab}</span>
              </a>
            </p>
          </div>
        </div>

        {/* Decorative: the logo link above already names the brand. */}
        <div className={styles.wordmarkWrap} aria-hidden="true">
          {/* The wordmark's gradient, which .wordmark's CSS `fill` points at. */}
          <svg className={styles.gradientDefs} aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="footer-wordmark-gradient" x1="0" y1="0" x2="0" y2="1">
                {/* The dark stop is --color-bg-inverse-strong: change it with the token. */}
                <stop offset="0%" stopColor="#f0e9dd" />
                {/* <stop offset="50%" stopColor="#0a080725" /> */}
                <stop offset="85%" stopColor="#0a0807" />
              </linearGradient>
            </defs>
          </svg>
          <Logo variant="wordmark" className={styles.wordmark} />
        </div>
      </div>
    </footer>
  );
}

/** Each link says when it is the page being read (aria-current, WCAG 2.4.8). */
function LinkColumn({
  id,
  title,
  links,
}: {
  id: string;
  title: string;
  links: readonly NavLinkData[];
}) {
  return (
    <div className={styles.linkCol}>
      {/* Labelled by the visible heading, so name and text cannot drift. */}
      <h2 className={styles.linkColTitle} id={id}>
        {title}
      </h2>
      <ul className={styles.linkList} aria-labelledby={id}>
        {links.map(({ href, label }) => (
          <li key={href}>
            <NavLink className={styles.link} href={href}>
              <RollingText>{label}</RollingText>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
