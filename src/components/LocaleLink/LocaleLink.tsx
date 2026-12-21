"use client";

import Link from "next/link";
import { useRef, type ComponentProps } from "react";
import { focusMain } from "../../lib/focus-main";
import { localePath, type Locale } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * next/link kept in the page's language (/packages becomes /ar/packages on an
 * Arabic page); external links, fragments, phone numbers and files pass
 * through (localePath). `locale` fixes the language, for the bilingual 404.
 *
 * A link to the open page scrolls to its top, which Next skips. A link pressed
 * below the page's start moves focus to <main>, since Next leaves it on the
 * old link (WCAG 2.4.3); focus in the bar or nav and in-page links are left.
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
