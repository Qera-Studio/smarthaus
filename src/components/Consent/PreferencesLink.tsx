"use client";

import type { MouseEvent, ReactNode } from "react";
import { OPEN_PREFERENCES_EVENT, PREFERENCES_ROUTE } from "../../lib/consent";
import { localePath } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

type PreferencesLinkProps = {
  className?: string;
  children: ReactNode;
};

/**
 * The footer's "Cookie Preferences" link. A plain click opens the panel in
 * place (ConsentShell listens). It stays a real link to /cookie-preferences:
 * the no-JS path, a new tab's target, and the permanent withdrawal route
 * Legal §6 requires. A native <a>, so the fallback page is never prefetched.
 */
export function PreferencesLink({ className, children }: PreferencesLinkProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Modified clicks keep the browser's own behaviour.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.dispatchEvent(new Event(OPEN_PREFERENCES_EVENT));
  };

  // On its own page it is the page being read (WCAG 2.4.8).
  const { path, locale } = usePage();
  const here = path === PREFERENCES_ROUTE;

  return (
    <a
      href={localePath(PREFERENCES_ROUTE, locale)}
      className={className}
      onClick={onClick}
      aria-current={here ? "page" : undefined}
    >
      {children}
    </a>
  );
}
