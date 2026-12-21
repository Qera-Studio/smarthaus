"use client";

import Link from "next/link";
import { useRef, type ComponentProps } from "react";
import { focusMain } from "../../lib/focus-main";
import { localePath, type Locale } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * Every internal link on the site: next/link, kept in the page's language, so
 * a link on an Arabic page stays in Arabic (/ar/packages). Another site, a
 * fragment, a phone number and a file are left as they are (localePath). The
 * links Sanity holds go through it too.
 *
 * `locale` fixes the language instead, for the one page that is both: the 404
 * for an address no page answers (src/app/global-not-found.tsx), where /ar/x
 * would otherwise send its English way home to /ar.
 *
 * A link to the page already open goes back to its top, as it does on a site
 * without a router: Next takes it for no change and leaves the page where it
 * is, so the bar's "Book a site visit" did nothing six screens down /visit.
 *
 * And a link pressed below the page's start hands the keyboard to <main>,
 * which the layout keeps across pages: Next leaves focus where it was, so
 * after a footer link the page showed its top while the next Tab went back
 * to the foot (WCAG 2.4.3). Focus in the bar or the nav is left alone, as
 * is a link to a place on a page; a new tab, Back and Forward and the
 * Solutions menu's opening never reach onNavigate.
 */
export function LocaleLink({
  href,
  locale,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "locale"> & { href: string; locale?: Locale }) {
  const page = usePage();
  const link = useRef<HTMLAnchorElement>(null);
  const to = localePath(href, locale ?? page.locale);
  return (
    <Link
      ref={link}
      href={to}
      onNavigate={() => {
        if (to.includes("#")) return;
        if (to === page.href) window.scrollTo({ top: 0, behavior: "instant" });
        focusMain(link.current);
      }}
      {...props}
    />
  );
}
