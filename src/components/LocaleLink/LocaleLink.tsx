"use client";

import Link from "next/link";
import { useRef, useState, type ComponentProps } from "react";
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
 *
 * `prefetchOnIntent` fetches the page ahead only once a pointer, a focus or a
 * finger reaches the link, Next's own hover-triggered prefetch, and never
 * just because it is on screen. It takes the link's own pointerenter, focus
 * and touchstart.
 */
export function LocaleLink({
  href,
  locale,
  prefetchOnIntent,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "locale"> & {
  href: string;
  locale?: Locale;
  prefetchOnIntent?: boolean;
}) {
  const page = usePage();
  const link = useRef<HTMLAnchorElement>(null);
  const [intent, setIntent] = useState(false);
  const to = localePath(href, locale ?? page.locale);
  const intend = () => setIntent(true);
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
      {...(prefetchOnIntent && {
        prefetch: intent ? null : false,
        onPointerEnter: intend,
        onFocus: intend,
        onTouchStart: intend,
      })}
    />
  );
}
