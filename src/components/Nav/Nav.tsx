import { LocaleLink as Link } from "../LocaleLink";
import { ui } from "../../content/ui";
import { NAV_LINKS } from "../../lib/nav-links";
import { requestLocale } from "../../lib/request-locale";
import { getSettings, SOLUTION_SLUGS, solutionPath } from "../../sanity/content";
import type { SolutionsMenu as SolutionsMenuData } from "../../sanity/types";
import { Logo } from "../Logo";
import { RollingText } from "../RollingText";
import { NavLink } from "./NavLink";
import { NavShell } from "./NavShell";
import { SolutionsMenu, type SolutionLink } from "./SolutionsMenu";
import styles from "./Nav.module.scss";

/**
 * The Solutions item opens the menu of the eight solutions, and is a button
 * that goes nowhere. Its href is the section it marks as current.
 */
const MENU_HREF = "/solutions";

/**
 * Where each solution goes: its own page once it has one (a solutionPage
 * document, SOLUTION_SLUGS), the menu's address until then.
 */
export function solutionLinks({ href, items }: SolutionsMenuData): { items: SolutionLink[] } {
  return {
    items: items.map((item) => {
      const page = SOLUTION_SLUGS.includes(item.id);
      return { ...item, href: page ? solutionPath(item.id) : href, page };
    }),
  };
}

/**
 * Server Component. Renders every visible piece and hands them to NavShell,
 * which adds only the open/stuck state — so Link, Logo and RollingText stay
 * out of the client bundle.
 */
export async function Nav() {
  const menu = solutionLinks((await getSettings()).solutionsMenu);
  const t = ui(await requestLocale());
  return (
    // The logo does not prefetch: it is on every page, and fetching the
    // homepage ahead brought its first screen's files, the glass ground among
    // them, to pages that never show them (e2e/logo-prefetch.spec.ts).
    <NavShell
      brandMark={
        <Link href="/" prefetch={false} className={styles.logo} aria-label={t.logoHome}>
          <Logo variant="mark" size={24} className={styles.brandMark} />
        </Link>
      }
      brandFull={
        <Link href="/" prefetch={false} className={styles.logo} aria-label={t.logoHome}>
          <Logo size={19.2} className={styles.brandFull} />
        </Link>
      }
      links={
        <ul className={styles.list}>
          {NAV_LINKS.map(({ href, label }) => (
            <li
              key={href}
              className={styles.item}
              // NavShell opens the menu from anywhere inside this item: the
              // link, and from lg the panel hanging under the bar.
              data-menu-zone={href === MENU_HREF || undefined}
            >
              <NavLink href={href} className={styles.link} menu={href === MENU_HREF}>
                <RollingText>{t.navLinks[href] ?? label}</RollingText>
              </NavLink>
              {href === MENU_HREF && (
                <div className={styles.menu} data-menu-panel>
                  <div className={styles.menuInner}>
                    <SolutionsMenu
                      menu={menu}
                      classes={{
                        root: styles.menuBody,
                        list: styles.menuList,
                        item: styles.menuItem,
                        link: styles.menuLink,
                        media: styles.menuMedia,
                        image: styles.menuImage,
                      }}
                      sizes="21rem"
                    />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      }
      cta={
        <Link href="/contact" className={styles.cta}>
          {t.bookVisit}
        </Link>
      }
      solutions={
        <SolutionsMenu
          menu={menu}
          classes={{
            root: styles.subBody,
            list: styles.subList,
            item: styles.subItem,
            link: styles.subLink,
            media: styles.subMedia,
            image: styles.subImage,
          }}
          sizes="(min-width: 25rem) 25rem, 100vw"
          swipe
        />
      }
      footer={
        <>
          <Logo variant="wordmark" size={18} className={styles.footerMark} />
          <span className={styles.footerBy}>by MapleTech</span>
        </>
      }
    />
  );
}
