"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isCurrentPath } from "../../lib/nav-links";

/**
 * A nav link that says when it is the current page: aria-current="page" for
 * assistive technology, and nothing visual (CLAUDE.md, 2.4.8). The one client
 * piece of an otherwise server-rendered nav, because only the client router
 * knows the path after a soft navigation.
 *
 * `menu` makes it the button that opens a menu instead (Solutions, 2026-12-04:
 * a click opens the menu and goes nowhere). It keeps the mark on every page of
 * its section; NavShell says whether its menu is open.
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
  const current = isCurrentPath(usePathname() ?? "", href) ? "page" : undefined;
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
