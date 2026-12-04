"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { localePath } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * Every internal link on the site: next/link, kept in the page's language, so
 * a link on an Arabic page stays in Arabic (/ar/pricing). Another site, a
 * fragment, a phone number and a file are left as they are (localePath). The
 * links Sanity holds go through it too.
 */
export function LocaleLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={localePath(href, usePage().locale)} {...props} />;
}
