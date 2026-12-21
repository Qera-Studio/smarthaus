"use client";

import { LocaleLink as Link } from "../LocaleLink";
import type { ReactNode } from "react";
import { isCurrentPath } from "../../lib/nav-links";
import { usePage } from "../../lib/use-page";

/**
 * A nav link with aria-current="page" on the current page (WCAG 2.4.8), a
 * client piece because only the router knows the path after a soft navigation.
 * `menu` makes it the button that opens a menu, current on its whole section.
 */
export function NavLink({
  href,
  className,
  children,
  menu,
}: {
  href: string;
  className?: string | undefined;
  children: ReactNode;
  menu?: boolean;
}) {
  // English path against English href; LocaleLink adds the /ar.
  const current = isCurrentPath(usePage().path, href) ? "page" : undefined;
  return menu ? (
    <button type="button" className={className} aria-current={current}>
      {children}
    </button>
  ) : (
    <Link href={href} className={className} aria-current={current}>
      {children}
    </Link>
  );
}
