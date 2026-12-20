"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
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
 */
export function LocaleLink({
  href,
  locale,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "locale"> & { href: string; locale?: Locale }) {
  const page = usePage();
  const to = localePath(href, locale ?? page.locale);
  return (
    <Link
      href={to}
      onNavigate={() => {
        if (to === page.href) window.scrollTo({ top: 0, behavior: "instant" });
      }}
      {...props}
    />
  );
}
