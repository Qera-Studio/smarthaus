import { ui } from "../../content/ui";
import { direction, type Locale } from "../../lib/locale";
import { Button } from "../Button";
import { LocaleLink as Link } from "../LocaleLink";

/**
 * What a 404 says and the ways on from it, in one language: the line, the way
 * home, and the three pages a lost visitor most likely wanted (Shivanshu,
 * 2026-12-20). The 404 inside the site shows one; the one for an address no
 * page answers shows both languages' (src/app/global-not-found.tsx).
 *
 * Solutions goes to the homepage's hardware, where every solution has its
 * link: /solutions is a coming-soon page, and nothing links to it.
 *
 * Styled by attribute in globals.scss, as both 404s are: see there for why.
 */
export function NotFoundWays({
  locale,
  variant = "solid",
}: {
  locale: Locale;
  variant?: "solid" | "outline";
}) {
  const t = ui(locale);
  return (
    <div data-not-found="ways" lang={locale} dir={direction(locale)}>
      <p data-not-found="body">{t.notFoundBody}</p>
      {/* The wrapper owns the spacing, not the button: see Button.tsx. */}
      <div data-not-found="cta">
        <Button href="/" locale={locale} variant={variant}>
          {t.backHome}
        </Button>
      </div>
      <ul data-not-found="links">
        <li>
          <Link href="/packages" locale={locale}>
            {t.navLinks["/packages"]}
          </Link>
        </li>
        <li>
          <Link href="/#hardware" locale={locale}>
            {t.navLinks["/solutions"]}
          </Link>
        </li>
        <li>
          <Link href="/contact" locale={locale}>
            {t.contactLink}
          </Link>
        </li>
      </ul>
    </div>
  );
}
